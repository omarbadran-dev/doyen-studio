import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Browser } from './cdp.ts';
import { DESIGN, designFindings, fallbackFonts, type DesignFacts } from './design.ts';
import { FORMS, formFindings, type FormFacts } from './forms.ts';
import { META } from './page-scripts.ts';
import type { Finding } from './report.ts';

const AXE = path.resolve(import.meta.dirname, '..', 'vendor', 'axe.min.js');
export const MIN_TARGET = 44;

export interface Measured {
  overflow: { scrollWidth: number; widest: string[] } | null;
  small: string[];
  smallCount: number;
  covered: string[];
  coveredCount: number;
  /** For each covering layer: how many controls it sits on, and how much of the screen it fills. */
  coverers: Record<string, { count: number; share: number }>;
}

// Runs inside the page. Kept as a string so nothing from this file's scope is needed there.
export const MEASURE = `(() => {
  const name = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '';
    return (el.tagName.toLowerCase() + id + cls).replace(/[^a-zA-Z0-9#._-]/g, '').slice(0, 60);
  };
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  const doc = document.documentElement;
  // On a phone the browser widens innerWidth to fit content that overflows; clientWidth keeps
  // the device width.
  const viewport = Math.min(window.innerWidth, doc.clientWidth || window.innerWidth);
  // Inside a scrolling or clipping box, wide content is that box's business, not the page's,
  // unless it is positioned out of it (an absolute element whose containing block is further up).
  const clipped = (el) => {
    let pos = getComputedStyle(el).position;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      if (pos === 'fixed') return false;
      const cs = getComputedStyle(a);
      if (pos === 'absolute' && cs.position === 'static') continue;
      if (cs.overflowX !== 'visible') return true;
      pos = cs.position;
    }
    return false;
  };
  let overflow = null;
  if (doc.scrollWidth > viewport + 1) {
    const wide = Array.from(document.body.querySelectorAll('*'))
      .filter(shown)
      .filter((el) => !clipped(el))
      .map((el) => ({ el, right: el.getBoundingClientRect().right, width: el.getBoundingClientRect().width }))
      .filter((x) => x.right > viewport + 1)
      .sort((a, b) => b.width - a.width)
      .filter((x, i, all) => !all.some((y, j) => j !== i && x.el.contains(y.el) && y.width >= x.width - 1))
      .slice(0, 3)
      .map((x) => name(x.el) + ' (' + Math.round(x.width) + 'px wide)');
    overflow = { scrollWidth: doc.scrollWidth, widest: wide };
  }
  const all = Array.from(document.querySelectorAll(
    'a[href], button, select, textarea, [role="button"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])'
  )).filter(shown);
  const targets = all.filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width < ${MIN_TARGET} || r.height < ${MIN_TARGET};
  });
  // A control can look fine and still be untappable because something is painted over it.
  const covered = [];
  const coverers = {};
  for (const el of all.slice(0, 80)) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
    const top = document.elementFromPoint(x, y);
    if (top && top !== el && !el.contains(top)) {
      covered.push(name(el) + ' is under ' + name(top));
      // An intro is a fixed layer with children; count the layer, not whichever child is on top.
      let layer = top;
      for (let n = top; n && n !== document.body; n = n.parentElement) {
        if (getComputedStyle(n).position === 'fixed') layer = n;
      }
      const box = layer.getBoundingClientRect();
      const share = Math.min(1, (Math.max(0, box.width) * Math.max(0, box.height)) / (innerWidth * innerHeight));
      const key = name(layer);
      coverers[key] = { count: ((coverers[key] && coverers[key].count) || 0) + 1, share };
    }
  }
  window.scrollTo(0, 0);
  return {
    overflow,
    coveredCount: covered.length,
    covered: covered.slice(0, 5),
    coverers,
    smallCount: targets.length,
    small: targets.slice(0, 5).map((el) => {
      const r = el.getBoundingClientRect();
      return name(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height);
    }),
  };
})()`;

const RUN_AXE = `axe.run(document, {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
  resultTypes: ['violations'],
}).then((r) => r.violations
  .filter((v) => v.impact === 'critical' || v.impact === 'serious')
  .map((v) => ({
    id: v.id,
    impact: v.impact,
    count: v.nodes.length,
    nodes: v.nodes.slice(0, 3).map((n) => {
      const data = (n.any[0] && n.any[0].data) || {};
      const ratio = data.contrastRatio ? ' ' + data.contrastRatio + ':1, needs ' + data.expectedContrastRatio : '';
      return String(n.target[0]).replace(/[^a-zA-Z0-9#._ >:()\\[\\]="-]/g, '').slice(0, 70) + ratio;
    }),
  })))`;

const HINTS: Record<string, string> = {
  'color-contrast': 'darken the text or lighten the background until the ratio is met',
  label: 'give the control a visible <label for> or an aria-label',
  'button-name': 'give the button visible text or an aria-label',
  'link-name': 'give the link visible text or an aria-label',
  'image-alt': 'add alt text (alt="" if the image is decoration)',
  'html-has-lang': 'set <html lang="…">',
  'scrollable-region-focusable': 'add tabindex="0" (and an aria-label) to the scrolling wrapper',
};

export async function evaluate<T>(
  browser: Browser,
  session: string,
  expression: string,
): Promise<T> {
  const out = await browser.send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true },
    session,
    30_000,
  );
  if (out.exceptionDetails) throw new Error('A check script failed inside the page');
  return (out.result as { value: T }).value;
}

/** Asks the browser which font really drew each tagged Arabic element. */
export async function drawnFonts(
  browser: Browser,
  session: string,
  facts: DesignFacts,
): Promise<string[]> {
  if (!facts.arabicStacks.length) return [];
  try {
    await browser.send('DOM.enable', {}, session);
    await browser.send('CSS.enable', {}, session);
    const { root } = (await browser.send('DOM.getDocument', { depth: 0 }, session)) as {
      root: { nodeId: number };
    };
    const drawn: (string | null)[] = [];
    for (let i = 0; i < facts.arabicStacks.length; i++) {
      const { nodeId } = await browser.send(
        'DOM.querySelector',
        { nodeId: root.nodeId, selector: `[data-doyen-ar="${i}"]` },
        session,
      );
      const { fonts } = (await browser.send(
        'CSS.getPlatformFontsForNode',
        { nodeId },
        session,
      )) as { fonts?: { familyName: string; glyphCount: number }[] };
      const main = [...(fonts ?? [])].sort((a, b) => b.glyphCount - a.glyphCount)[0];
      drawn.push(main?.familyName ?? null);
    }
    return fallbackFonts(facts.arabicStacks, drawn);
  } catch {
    // The font check is a bonus; without it the other design checks still stand.
    return [];
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A layer that fills most of the screen and sits on most of the covered controls: an intro or a veil. */
function blanket(m: Measured): string | null {
  const [name, layer] =
    Object.entries(m.coverers ?? {}).sort((a, b) => b[1].count - a[1].count)[0] ?? [];
  if (!name || !layer) return null;
  return layer.count >= 2 && layer.share >= 0.5 && layer.count / m.coveredCount >= 0.6
    ? name
    : null;
}

export interface Blocked {
  by: string;
  seconds: number;
  lifted: boolean;
}

/**
 * Measures the page once any opening layer has lifted. An intro that covers every control is one
 * fact (how long it blocks), not dozens of covered buttons.
 */
export async function measureSettled(
  browser: Browser,
  session: string,
  settledMs: number,
): Promise<{ measured: Measured; blocked: Blocked | null }> {
  let measured = await evaluate<Measured>(browser, session, MEASURE);
  const by = blanket(measured);
  if (!by) return { measured, blocked: null };
  for (let waited = 1000; waited <= 8000; waited += 1000) {
    await pause(1000);
    measured = await evaluate<Measured>(browser, session, MEASURE);
    if (blanket(measured) !== by) {
      return { measured, blocked: { by, seconds: (settledMs + waited) / 1000, lifted: true } };
    }
  }
  return { measured, blocked: { by, seconds: (settledMs + 8000) / 1000, lifted: false } };
}

export function blockedFinding(label: string, blocked: Blocked | null): Finding[] {
  if (!blocked) return [];
  const long = !blocked.lifted || blocked.seconds > 3;
  return [
    {
      area: 'PHONE',
      weight: long ? 96 : 30,
      advisory: !long,
      text: blocked.lifted
        ? `${label}: an opening layer (${blocked.by}) covers every control for about ${blocked.seconds} s after the page loads`
        : `${label}: a layer (${blocked.by}) still covers every control ${blocked.seconds} s after the page loads`,
      fix: long
        ? 'let the visitor through at once: shorten the intro, let a tap skip it, or give it pointer-events: none'
        : 'keep the intro this short, and skip it for repeat visits and reduced motion',
    },
  ];
}

export interface MeasureScope {
  /** Report sideways scroll at this width. */
  width: number;
  /** Tap targets are counted once, at the main phone width. */
  targets: boolean;
  covered: boolean;
}

export function measureFindings(label: string, m: Measured, scope: MeasureScope): Finding[] {
  const findings: Finding[] = [];
  const many = (n: number) => n > 1;
  if (m.overflow) {
    findings.push({
      area: 'PHONE',
      weight: 100,
      text: `${label} scrolls sideways at ${scope.width}px (content is ${m.overflow.scrollWidth}px wide) — widest: ${m.overflow.widest.join(', ') || 'not identified'}`,
      fix: 'let it wrap or stack below 640px, or put only that element in an overflow-x:auto wrapper; an absolutely positioned element (such as a visually hidden label) escapes that wrapper unless the wrapper has position: relative',
    });
  }
  if (scope.covered && m.coveredCount) {
    findings.push({
      area: 'PHONE',
      weight: 95,
      text: `${label}: ${m.coveredCount} control${many(m.coveredCount) ? 's' : ''} cannot be tapped because something covers ${many(m.coveredCount) ? 'them' : 'it'} — ${m.covered.join(', ')}`,
      fix: 'move the control clear of the covering element, or give that element pointer-events: none if it is decoration',
    });
  }
  if (scope.targets && m.smallCount) {
    findings.push({
      area: 'PHONE',
      weight: 60 + m.smallCount,
      text: `${label}: ${m.smallCount} tap target${many(m.smallCount) ? 's' : ''} under ${MIN_TARGET}×${MIN_TARGET}px — ${m.small.join(', ')}`,
      fix: `min-height: ${MIN_TARGET}px and min-width: ${MIN_TARGET}px (padding counts) on buttons, links, inputs and selects`,
    });
  }
  return findings;
}

export async function axeFindings(
  browser: Browser,
  session: string,
  label: string,
): Promise<Finding[]> {
  await evaluate(browser, session, `${readFileSync(AXE, 'utf8')}; undefined`);
  const violations = await evaluate<
    { id: string; impact: string; count: number; nodes: string[] }[]
  >(browser, session, RUN_AXE);
  return violations.map((v) => ({
    area: 'A11Y' as const,
    weight: (v.impact === 'critical' ? 90 : 70) + v.count,
    text: `${label}: ${v.id} (${v.impact}) ×${v.count} — ${v.nodes.join('; ')}`,
    fix: HINTS[v.id] ?? `see the axe rule "${v.id}"`,
  }));
}

/** Collects runtime problems for one tab until the returned function is called. */
export function watchErrors(browser: Browser, session: string): () => string[] {
  const errors: string[] = [];
  const urls = new Map<string, string>();
  const short = (url: string) => {
    try {
      const u = new URL(url);
      return (u.pathname.split('/').slice(-2).join('/') || u.host)
        .replace(/[^\w./-]/g, '')
        .slice(0, 60);
    } catch {
      return 'a request';
    }
  };
  const offs = [
    browser.on('Network.requestWillBeSent', (params, from) => {
      const request = params.request as { url?: string } | undefined;
      if (from === session) urls.set(String(params.requestId), String(request?.url ?? ''));
    }),
    browser.on('Network.responseReceived', (params, from) => {
      if (from !== session) return;
      const response = params.response as { url?: string; status?: number } | undefined;
      const status = Number(response?.status ?? 0);
      if (status >= 400 && !String(response?.url ?? '').startsWith('data:')) {
        errors.push(`${status} for ${short(String(response?.url ?? ''))}`);
      }
    }),
    browser.on('Runtime.exceptionThrown', (_p, from) => {
      if (from === session) errors.push('uncaught exception');
    }),
    browser.on('Runtime.consoleAPICalled', (params, from) => {
      if (from === session && params.type === 'error') errors.push('console.error');
    }),
    browser.on('Network.loadingFailed', (params, from) => {
      if (from !== session || params.canceled) return;
      const reason = String(params.errorText ?? 'failed').replace(/[^\w:.-]/g, '');
      // A prefetch served from nowhere, or a navigation that replaced a request: not a visitor's problem.
      if (/ERR_CACHE_MISS|ERR_ABORTED/.test(reason)) return;
      errors.push(`failed request ${short(urls.get(String(params.requestId)) ?? '')} (${reason})`);
    }),
  ];
  return () => {
    for (const off of offs) off();
    return errors;
  };
}

export function errorFinding(label: string, errors: string[]): Finding[] {
  if (!errors.length) return [];
  const kinds = [...new Set(errors)].slice(0, 4).join('; ');
  return [
    {
      area: 'PAGE',
      weight: 80,
      text: `${label}: ${errors.length} runtime problem${errors.length > 1 ? 's' : ''} while loading — ${kinds}`,
      fix: 'open the page with the browser console and fix the first error',
    },
  ];
}

export interface MetaFacts {
  title: string | null;
  missing: string[];
}

/** Sharing metadata (Open Graph, Twitter Card, title, description) — what a link preview shows. */
export function metaFindings(label: string, facts: MetaFacts): Finding[] {
  if (!facts.missing.length) return [];
  return [
    {
      area: 'PAGE',
      weight: 60,
      text: `${label}: link preview is incomplete — missing ${facts.missing.join(', ')}`,
      fix: 'add the missing meta tags in <head>: og:title, og:description, og:image (an absolute URL to a 1200×630 image), og:url or a canonical link, twitter:card, and meta[name="description"]',
    },
  ];
}

/** Sets the viewport (phone widths get touch and a phone height) and loads the page. */
// How a control looks, with its pseudo-elements and its parent (rings are often drawn there).
const FOCUS_LOOK = `(el) => {
  const keys = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderTopColor',
    'borderBottomColor', 'backgroundColor', 'color', 'textDecorationLine', 'opacity'];
  const look = (e, pseudo) => { const cs = getComputedStyle(e, pseudo); return keys.map((k) => cs[k]).join('|'); };
  return [look(el), look(el, '::before'), look(el, '::after'), el.parentElement ? look(el.parentElement) : ''].join('#');
}`;

/**
 * Tabs through the page as a keyboard user does and names the controls whose look does not change
 * at all when they are reached (WCAG 2.4.7). Done at desktop width, where keyboards are used.
 */
export async function focusFindings(
  browser: Browser,
  session: string,
  label: string,
  maxStops = 30,
): Promise<Finding[]> {
  await evaluate(
    browser,
    session,
    `(() => { const look = ${FOCUS_LOOK}; window.__doyenFocus = new Map();
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
      for (const el of document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]'))
        window.__doyenFocus.set(el, look(el)); return true; })()`,
  );
  const unseen: string[] = [];
  const visited = new Set<string>();
  for (let i = 0; i < maxStops; i++) {
    for (const type of ['keyDown', 'keyUp'] as const) {
      await browser.send(
        'Input.dispatchKeyEvent',
        { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
        session,
      );
    }
    await pause(150);
    const stop = await evaluate<{ id: string; name: string; changed: boolean } | null>(
      browser,
      session,
      `(() => { const el = document.activeElement; if (!el || el === document.body) return null;
        const look = ${FOCUS_LOOK}; const before = window.__doyenFocus.get(el);
        if (!el.__doyenId) el.__doyenId = String(Math.random());
        const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40);
        return { id: el.__doyenId, name, changed: before === undefined || before !== look(el) }; })()`,
    );
    if (!stop || visited.has(stop.id)) break;
    visited.add(stop.id);
    if (!stop.changed) unseen.push(`"${stop.name}"`);
  }
  if (!unseen.length) return [];
  return [
    {
      area: 'A11Y',
      weight: 6,
      text: `${label}: ${unseen.length} control${unseen.length === 1 ? ' shows' : 's show'} no visible focus when reached with the keyboard — ${unseen.slice(0, 4).join(', ')}`,
      fix: 'give them a :focus-visible style (an outline or ring with 3:1 contrast); never remove the outline without a replacement',
    },
  ];
}

export async function load(
  browser: Browser,
  session: string,
  url: string,
  width: number,
  settleMs = 600,
): Promise<void> {
  const mobile = width < 900;
  await browser.send(
    'Emulation.setDeviceMetricsOverride',
    { width, height: viewportHeight(width), deviceScaleFactor: 1, mobile },
    session,
  );
  await browser.send('Emulation.setTouchEmulationEnabled', { enabled: mobile }, session);
  const loaded = browser.once('Page.loadEventFired', session, 15_000);
  await browser.send('Page.navigate', { url }, session);
  await loaded;
  await new Promise((resolve) => setTimeout(resolve, settleMs));
}

/** The height load() gives a viewport of this width: a phone's or a laptop's. */
export const viewportHeight = (width: number) => (width < 900 ? 844 : 900);

export interface Clip {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A photo of the page. With `clip` (in page coordinates) it is exactly that rectangle: when a
 * page is wider than the phone, the browser grows the layout and pans what is visible, so "what
 * is on screen now" is not a fixed place, and the first screen must be asked for by position.
 */
export async function screenshot(
  browser: Browser,
  session: string,
  file: string,
  format: 'png' | 'jpeg' = 'png',
  clip?: Clip,
): Promise<string> {
  const shot = await browser.send(
    'Page.captureScreenshot',
    {
      ...(format === 'jpeg' ? { format, quality: 70 } : { format }),
      ...(clip ? { clip: { ...clip, scale: 1 } } : {}),
    },
    session,
  );
  writeFileSync(file, Buffer.from(String(shot.data), 'base64'));
  return file;
}

/** The first screen a visitor sees at this width. */
export const firstScreen = (width: number): Clip => ({
  x: 0,
  y: 0,
  width,
  height: viewportHeight(width),
});

export async function openPage(browser: Browser): Promise<string> {
  const session = await browser.newPage();
  await browser.send('Page.enable', {}, session);
  await browser.send('Runtime.enable', {}, session);
  await browser.send('Network.enable', {}, session);
  return session;
}

export interface PageCheck {
  findings: Finding[];
  screenshots: string[];
}

/** Phone first: 360 px is where the layout breaks, so every measurement is taken there. */
export async function checkPage(
  browser: Browser,
  url: string,
  label: string,
  shotDir: string,
): Promise<PageCheck> {
  const session = await openPage(browser);
  const stopWatching = watchErrors(browser, session);
  const slug = label.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';
  const screenshots: string[] = [];
  try {
    await load(browser, session, url, 360);
    const { measured, blocked } = await measureSettled(browser, session, 600);
    screenshots.push(
      await screenshot(
        browser,
        session,
        path.join(shotDir, `${slug}-phone-360.png`),
        'png',
        firstScreen(360),
      ),
    );
    const findings = [
      ...blockedFinding(label, blocked),
      ...measureFindings(label, measured, { width: 360, targets: true, covered: true }),
      ...(await axeFindings(browser, session, label)),
    ];
    findings.push(...formFindings(label, await evaluate<FormFacts>(browser, session, FORMS)));
    const facts = await evaluate<DesignFacts>(browser, session, DESIGN);
    findings.push(...designFindings(label, facts, await drawnFonts(browser, session, facts)));
    findings.push(
      ...metaFindings(label, await evaluate<MetaFacts>(browser, session, META)),
    );
    findings.push(...errorFinding(label, stopWatching()));
    await load(browser, session, url, 1280);
    screenshots.push(
      await screenshot(
        browser,
        session,
        path.join(shotDir, `${slug}-desktop-1280.png`),
        'png',
        firstScreen(1280),
      ),
    );
    findings.push(...(await focusFindings(browser, session, label)));
    return { findings, screenshots };
  } finally {
    stopWatching();
    await browser.closePage(session);
  }
}
