import { lookup } from 'node:dns/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import path from 'node:path';
import { page } from './theme.ts';
import { watchWeight, type Weight } from './audit.ts';
import { evaluate, load, openPage, screenshot } from './browser.ts';
import { Browser, findBrowser } from './cdp.ts';

/**
 * Real reference sites as evidence for a design direction (spec §5.1, D-04): what they look like
 * on a phone and a desktop, how they scroll, and the facts behind the look. A capture is evidence
 * for a person's decision, never a template to copy.
 */

// Not the public internet: this host, private networks, shared and link-local space, documentation
// and benchmarking ranges, multicast and reserved space (RFC 6890).
const BLOCKED_V4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

const v4Number = (a: string) => a.split('.').reduce((n, part) => n * 256 + Number(part), 0);

function blockedV4(address: string): boolean {
  const n = v4Number(address);
  return BLOCKED_V4.some(([base, bits]) => {
    const size = 2 ** (32 - bits);
    return Math.floor(n / size) === Math.floor(v4Number(base) / size);
  });
}

/** Eight 16-bit groups, with "::" expanded and a dotted IPv4 tail converted. */
function v6Groups(address: string): number[] | null {
  let a = address.toLowerCase().split('%')[0]!;
  const dotted = /(\d+\.\d+\.\d+\.\d+)$/.exec(a);
  if (dotted) {
    const n = v4Number(dotted[1]!);
    a = `${a.slice(0, -dotted[1]!.length)}${Math.floor(n / 65536).toString(16)}:${(n % 65536).toString(16)}`;
  }
  const [head, tail] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = tail !== undefined && tail ? tail.split(':') : [];
  const fill = a.includes('::') ? 8 - left.length - right.length : 0;
  const groups = [...left, ...Array(Math.max(0, fill)).fill('0'), ...right].map((g) =>
    parseInt(g, 16),
  );
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff) ? groups : null;
}

const v4From = (hi: number, lo: number) => [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.');

export function privateAddress(address: string): boolean {
  if (isIP(address) === 4) return blockedV4(address);
  if (isIP(address) !== 6) return false;
  const g = v6Groups(address);
  if (!g) return true;
  const zeros = (n: number) => g.slice(0, n).every((x) => x === 0);
  if (zeros(8)) return true; // ::
  if (zeros(7) && g[7] === 1) return true; // ::1
  if (zeros(5) && g[5] === 0xffff) return blockedV4(v4From(g[6]!, g[7]!)); // ::ffff:a.b.c.d
  if (zeros(6)) return blockedV4(v4From(g[6]!, g[7]!)); // ::a.b.c.d (old IPv4-compatible)
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) {
    return blockedV4(v4From(g[6]!, g[7]!)); // NAT64
  }
  if (g[0] === 0x2002) return blockedV4(v4From(g[1]!, g[2]!)); // 6to4
  const first = g[0]!;
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00;
}

const LOCAL_NAME = /(^|\.)(localhost|local|internal|lan|home\.arpa)$/i;

/** A public address for this host, or why there is none. Any private answer disqualifies it. */
export async function publicAddress(
  host: string,
): Promise<{ address: string } | { refused: string }> {
  const bare = host.replace(/^\[|\]$/g, '');
  if (LOCAL_NAME.test(bare)) return { refused: 'a local address' };
  if (isIP(bare))
    return privateAddress(bare) ? { refused: 'a private address' } : { address: bare };
  try {
    const addresses = await lookup(bare, { all: true });
    if (!addresses.length || addresses.some((a) => privateAddress(a.address))) {
      return { refused: 'a name that points to a private address' };
    }
    return { address: (addresses.find((a) => a.family === 4) ?? addresses[0]!).address };
  } catch {
    return { refused: 'a name that does not resolve' };
  }
}

/** Public http(s) pages only: the tool fetches the open web, not this machine or its network. */
export async function publicUrl(raw: string, allowPrivate = false): Promise<URL | string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'not a URL';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'only http and https pages';
  if (url.username || url.password) return 'no credentials in the URL';
  if (allowPrivate) return url;
  const checked = await publicAddress(url.hostname);
  return 'refused' in checked ? checked.refused : url;
}

/**
 * Every request the page makes (redirects, frames, images, scripts) is paused and its host checked
 * before it may go out: the first URL being public says nothing about what the page loads next.
 */
const hostIsPublic = async (host: string): Promise<boolean> => {
  const checked = await publicAddress(host);
  return 'address' in checked;
};

export async function guardRequests(
  browser: Browser,
  session: string,
  isPublic: (host: string) => Promise<boolean> = hostIsPublic,
): Promise<() => void> {
  const verdicts = new Map<string, Promise<boolean>>();
  const allowed = (host: string) => {
    if (!verdicts.has(host)) verdicts.set(host, isPublic(host));
    return verdicts.get(host)!;
  };
  const off = browser.on('Fetch.requestPaused', (params, from) => {
    if (from !== session) return;
    const requestId = String(params.requestId);
    const raw = String((params.request as { url?: string } | undefined)?.url ?? '');
    void (async () => {
      let ok = false;
      try {
        const url = new URL(raw);
        if (url.protocol === 'data:' || url.protocol === 'blob:') ok = true;
        else if (url.protocol === 'http:' || url.protocol === 'https:')
          ok = await allowed(url.hostname);
      } catch {
        ok = false;
      }
      await browser
        .send(
          ok ? 'Fetch.continueRequest' : 'Fetch.failRequest',
          ok ? { requestId } : { requestId, errorReason: 'BlockedByClient' },
          session,
        )
        .catch(() => {});
    })();
  });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, session);
  return off;
}

export interface RefFacts {
  title: string;
  fonts: { role: string; family: string; size: string }[];
  colours: { hex: string; share: number; role: 'background' | 'text' }[];
  motion: string[];
  actions: string[];
  height: number;
}

// Runs inside the reference page. Everything it returns is page text and is treated as data.
const FACTS = `(() => {
  const quote = (t) => String(t || '').replace(/\\s+/g, ' ').trim().replace(/[^\\p{L}\\p{N} .,'’&:+()-]/gu, '').slice(0, 40);
  const hex = (c) => {
    const m = String(c).match(/[\\d.]+/g);
    if (!m || (m[3] !== undefined && Number(m[3]) < 0.5)) return null;
    return '#' + m.slice(0, 3).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('');
  };
  const fonts = [];
  for (const [role, sel] of [['heading', 'h1'], ['subheading', 'h2'], ['body', 'p'], ['button', 'a[class*=btn], button, a[class*=button]']]) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const s = getComputedStyle(el);
    fonts.push({ role, family: s.fontFamily.split(',')[0].replace(/["']/g, '').trim().slice(0, 40), size: s.fontSize });
  }
  const bg = new Map();
  const fg = new Map();
  // The page background usually sits on html or body, so they count too.
  for (const el of [document.documentElement, document.body, ...document.body.querySelectorAll('*')]) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const s = getComputedStyle(el);
    const b = hex(s.backgroundColor);
    if (b) bg.set(b, (bg.get(b) || 0) + r.width * r.height);
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim());
    const f = hasText ? hex(s.color) : null;
    if (f) fg.set(f, (fg.get(f) || 0) + 1);
  }
  const top = (map, total, role) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([h, v]) => ({ hex: h, share: Math.round((v / total) * 100), role }));
  const fgTotal = [...fg.values()].reduce((a, b) => a + b, 0) || 1;
  const motion = [];
  const scripts = Array.from(document.scripts).map((s) => s.src).join(' ').toLowerCase();
  if (window.gsap || /gsap/.test(scripts)) motion.push('GSAP');
  if (window.ScrollTrigger) motion.push('ScrollTrigger');
  if (window.Lenis || window.lenis || document.documentElement.classList.contains('lenis')) motion.push('Lenis');
  if (window.THREE || /three(\\.module)?(\\.min)?\\.js/.test(scripts) || document.querySelector('canvas')) motion.push('canvas or WebGL');
  if (/swiper/.test(scripts) || document.querySelector('.swiper')) motion.push('Swiper');
  if (document.querySelector('video[autoplay]')) motion.push('autoplay video');
  const actions = Array.from(document.querySelectorAll('a, button'))
    .filter((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0 && r.width > 0; })
    .map((el) => quote(el.innerText || el.getAttribute('aria-label')))
    .filter(Boolean).slice(0, 6);
  return {
    title: quote(document.title),
    fonts,
    // Nested boxes overlap, so a colour's share is of all painted background, not of the page.
    colours: [...top(bg, [...bg.values()].reduce((x, y) => x + y, 0) || 1, 'background'), ...top(fg, fgTotal, 'text')],
    motion,
    actions,
    height: document.documentElement.scrollHeight,
  };
})()`;

export interface RefCapture {
  url: string;
  captured: string;
  facts: RefFacts | null;
  weight: Weight | null;
  shots: { label: string; file: string }[];
  error?: string;
}

const slug = (url: URL) =>
  `${url.hostname}${url.pathname}`
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'page';

export async function captureRefs(
  urls: string[],
  outDir: string,
  options: {
    env?: NodeJS.ProcessEnv;
    allowPrivate?: boolean;
    frames?: number;
    log?: (l: string) => void;
  } = {},
): Promise<RefCapture[]> {
  const log = options.log ?? (() => {});
  mkdirSync(outDir, { recursive: true, mode: 0o700 });
  const executable = findBrowser(options.env);
  const results: RefCapture[] = [];
  if (!executable) {
    return urls.map((url) => ({
      url,
      captured: '',
      facts: null,
      weight: null,
      shots: [],
      error: 'no Chromium or Chrome found',
    }));
  }
  // Check every starting page first, then pin each name to the address that was checked, so the
  // browser cannot be sent elsewhere by a DNS answer that changes after the check.
  const planned: (URL | string)[] = [];
  const pins = new Map<string, string>();
  for (const raw of urls.slice(0, 8)) {
    const checked = await publicUrl(raw, options.allowPrivate);
    planned.push(checked);
    if (
      typeof checked === 'string' ||
      options.allowPrivate ||
      isIP(checked.hostname.replace(/^\[|\]$/g, ''))
    ) {
      continue;
    }
    const resolved = await publicAddress(checked.hostname);
    if ('address' in resolved && isIP(resolved.address) === 4)
      pins.set(checked.hostname, resolved.address);
  }
  const rules = [...pins].map(([host, address]) => `MAP ${host} ${address}`).join(',');
  const browser = new Browser(executable, rules ? [`--host-resolver-rules=${rules}`] : []);
  try {
    for (const [i, checked] of planned.entries()) {
      const raw = urls[i] ?? '';
      if (typeof checked === 'string') {
        results.push({
          url: raw.slice(0, 200),
          captured: '',
          facts: null,
          weight: null,
          shots: [],
          error: `refused: ${checked}`,
        });
        continue;
      }
      log(`capturing ${checked.href}`);
      const name = slug(checked);
      const capture: RefCapture = {
        url: checked.href,
        captured: new Date().toISOString(),
        facts: null,
        weight: null,
        shots: [],
      };
      const session = await openPage(browser);
      const unguard = options.allowPrivate ? () => {} : await guardRequests(browser, session);
      try {
        const stopWeight = watchWeight(browser, session);
        await load(browser, session, checked.href, 390, 2500);
        capture.weight = stopWeight();
        capture.facts = await evaluate<RefFacts>(browser, session, FACTS);
        capture.shots.push({
          label: 'phone, first screen',
          file: await screenshot(browser, session, path.join(outDir, `${name}-390.jpg`), 'jpeg'),
        });
        for (let i = 1; i <= (options.frames ?? 6); i++) {
          await browser
            .send(
              'Input.synthesizeScrollGesture',
              { x: 195, y: 600, yDistance: -700, speed: 1600 },
              session,
              30_000,
            )
            .catch(() => evaluate(browser, session, 'window.scrollBy(0, 700)'));
          await new Promise((resolve) => setTimeout(resolve, 1100));
          capture.shots.push({
            label: `phone, scrolled ${i * 700}px`,
            file: await screenshot(
              browser,
              session,
              path.join(outDir, `${name}-390-scroll-${i}.jpg`),
              'jpeg',
            ),
          });
          const done = await evaluate<boolean>(
            browser,
            session,
            'scrollY + innerHeight >= document.documentElement.scrollHeight - 2',
          );
          if (done) break;
        }
        await load(browser, session, checked.href, 1440, 2500);
        capture.shots.push({
          label: 'desktop, first screen',
          file: await screenshot(browser, session, path.join(outDir, `${name}-1440.jpg`), 'jpeg'),
        });
      } catch (error) {
        capture.error = (error instanceof Error ? error.message : String(error))
          .split('\n')[0]
          ?.slice(0, 160);
      } finally {
        unguard();
        await browser.closePage(session);
      }
      results.push(capture);
    }
  } finally {
    await browser.close();
  }
  writeFileSync(path.join(outDir, 'refs.json'), JSON.stringify(results, null, 2), { mode: 0o600 });
  return results;
}

const esc = (v: unknown) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

export function renderRefsText(captures: RefCapture[], report: string): string {
  const lines = ['doyen refs: real references, captured ' + new Date().toISOString().slice(0, 10)];
  for (const c of captures) {
    if (c.error && !c.facts) {
      lines.push(`- ${c.url}: ${c.error}`);
      continue;
    }
    const f = c.facts;
    lines.push(`- ${c.url} (captured ${c.captured.slice(0, 16)})`);
    if (f) {
      lines.push(
        `  fonts: ${f.fonts.map((x) => `${x.role} ${x.family} ${x.size}`).join('; ') || 'not read'}`,
      );
      lines.push(
        `  colours: ${f.colours.map((x) => `${x.role === 'background' ? 'bg' : 'text'} ${x.hex} ${x.share}%`).join(', ')}`,
      );
      lines.push(
        `  motion: ${f.motion.join(', ') || 'none detected'} · first-screen actions: ${f.actions.join(' | ') || 'none'}`,
      );
    }
    if (c.weight)
      lines.push(
        `  weight at load: ${c.weight.totalKb} KB (JavaScript ${c.weight.jsKb} KB, video ${c.weight.mediaKb} KB)`,
      );
  }
  lines.push(`screenshots and storyboards: ${report}`);
  lines.push(
    'Use these as evidence for a decision put to the user; take principles, never distinctive artwork or copy.',
  );
  return lines.join('\n');
}

const HEX = /^#[0-9a-f]{3,8}$/i;

export function writeRefsHtml(captures: RefCapture[], outDir: string): string {
  const rel = (file: string) => esc(path.relative(outDir, file).split(path.sep).join('/'));
  const sections = captures
    .map((c) => {
      const f = c.facts;
      // Only a real hex colour reaches a style attribute: a page's "colour" must not add CSS.
      const swatches = (f?.colours ?? [])
        .filter((x) => HEX.test(x.hex))
        .map(
          (x) =>
            `<li><span class="sw" style="background:${x.hex}"></span><span><b>${esc(x.hex)}</b> ${esc(x.role)} · ${x.share}%</span></li>`,
        )
        .join('');
      const shots = c.shots
        .map(
          (s) =>
            `<figure><img src="${rel(s.file)}" alt="${esc(s.label)}" loading="lazy"><figcaption>${esc(s.label)}</figcaption></figure>`,
        )
        .join('');
      const facts = f
        ? `<dl class="facts">
<dt>Fonts</dt><dd>${f.fonts.map((x) => `<span>${esc(x.role)} <b>${esc(x.family)}</b> ${esc(x.size)}</span>`).join('') || 'none found'}</dd>
<dt>Colours</dt><dd><ul class="swatches">${swatches || '<li>none found</li>'}</ul></dd>
<dt>Motion</dt><dd>${esc(f.motion.join(', ') || 'none detected')}</dd>
<dt>First-screen actions</dt><dd>${esc(f.actions.join(' · ') || 'none')}</dd></dl>`
        : '';
      return `<section class="card"><div class="card-head"><h2 class="url">${esc(c.url)}</h2>${c.error ? '<span class="badge problem">not captured</span>' : ''}<span class="meta">captured ${esc(c.captured)}</span></div>
${c.error ? `<p class="fix">${esc(c.error)}</p>` : ''}${facts}
${shots ? `<h3>Phone and desktop, then scrolling on a phone</h3><div class="strip refs">${shots}</div>` : ''}</section>`;
    })
    .join('\n');
  const body = `<div class="hero"><p class="eyebrow">Reference sites · ${captures.length} captured</p>
<h1>Evidence for a design decision</h1>
<p class="lede">Real sites, captured with the date. Take principles from them, such as how a menu opens or how much fits on the first screen, never their artwork, copy or distinctive look.</p></div>
${sections}`;
  const html = page({
    title: 'Reference sites',
    css: `.url { overflow-wrap: anywhere; font-size: 17px; }
.facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0 0 8px; font-size: 15px; }
.facts dt { color: var(--muted); } .facts dd { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; }
.swatches { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px 14px; }
.swatches li { display: flex; align-items: center; gap: 6px; }
.sw { width: 18px; height: 18px; border-radius: 5px; border: 1px solid var(--line-strong); flex: none; }
.refs figure img { height: 420px; width: auto; }
@media (max-width: 520px) { .facts { grid-template-columns: 1fr; } .facts dt { margin-top: 6px; } .refs figure img { height: 340px; } }`,
    body,
  });
  const file = path.join(outDir, 'refs.html');
  writeFileSync(file, html, { mode: 0o600 });
  return file;
}
