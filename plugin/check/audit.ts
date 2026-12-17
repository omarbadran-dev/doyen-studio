import { FORMS, formFindings, type FormFacts } from './forms.ts';
import { controlFindings, controlStates, type ControlSheet } from './controls.ts';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  firstScreen,
  axeFindings,
  blockedFinding,
  drawnFonts,
  errorFinding,
  evaluate,
  load,
  measureFindings,
  measureSettled,
  metaFindings,
  openPage,
  screenshot,
  watchErrors,
  type MetaFacts,
} from './browser.ts';
import { Browser, findBrowser } from './cdp.ts';
import { loadConfig, type ProjectConfig } from './config.ts';
import { MEASURE as MEASURE_SCRIPT } from './browser.ts';
import { DESIGN, designFindings, type DesignFacts } from './design.ts';
import { buildProject, outputDir } from './main.ts';
import { FRAME, LINKS, META, TEXT_STATE, draftsScript, verifyStuckScript } from './page-scripts.ts';
import { buildScript, freshBuild, hasBuildConsent } from './project.ts';
import type { Finding } from './report.ts';
import { serve } from './serve.ts';
import { cssFindings } from './css.ts';
import { DESIGN_MD_VERSION, designMdFindings } from './designmd.ts';
import { runImpeccable } from './impeccable.ts';
import { assetFindings, bundleScan, staticChecks } from './static.ts';

export interface AuditOptions {
  root: string;
  config: ProjectConfig;
  /** Pages to audit; the config's pages, then "/" when empty. */
  pages: string[];
  /** Also audit pages found by following links, up to maxPages in all. */
  crawl: boolean;
  maxPages: number;
  /** Scroll storyboard, reduced motion and scripts-off passes. Off = a quick audit. */
  deep: boolean;
  /** Serve this built folder as it is (a person auditing what is there). */
  siteAsIs?: string;
  /** Build before auditing (default). Off = serve the last build. */
  build: boolean;
  /** Run `npx impeccable detect` on the site as a design anti-pattern pass. Default on. */
  impeccable?: boolean;
  outDir: string;
  env: NodeJS.ProcessEnv;
  log: (line: string) => void;
}

export interface Frame {
  file: string;
  y: number;
  issues: string[];
}

export interface Weight {
  totalKb: number;
  jsKb: number;
  mediaKb: number;
  largestImage: { name: string; kb: number } | null;
}

export interface PageAudit {
  path: string;
  shots: { width: number; file: string }[];
  frames: Frame[];
  findings: Finding[];
  weight: Weight | null;
  links: string[];
  /** Each distinct control in each of its states, on a phone. */
  controls: ControlSheet[];
}

export interface AuditResult {
  root: string;
  siteDir: string | null;
  build: 'ok' | 'failed' | 'skipped' | 'none' | 'prebuilt';
  pages: PageAudit[];
  /** Findings that belong to the site rather than one page (secrets, broken links). */
  findings: Finding[];
  notMeasured: string[];
  viewports: number[];
  seconds: number;
}

const kb = (bytes: number) => Math.round(bytes / 1024);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const slugOf = (p: string) => p.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';

/** The narrowest width a phone user is likely to have and that the brief asks for. */
function phoneWidth(viewports: number[]): number {
  return (
    viewports.find((w) => w >= 375 && w <= 430) ??
    Math.min(...viewports.filter((w) => w < 900), 390)
  );
}

/** Records what the page downloads while it loads. */
export function watchWeight(browser: Browser, session: string): () => Weight {
  const types = new Map<string, { type: string; url: string }>();
  const sizes = new Map<string, number>();
  const offs = [
    browser.on('Network.responseReceived', (params, from) => {
      if (from !== session) return;
      const response = params.response as { url?: string } | undefined;
      types.set(String(params.requestId), {
        type: String(params.type),
        url: String(response?.url ?? ''),
      });
    }),
    browser.on('Network.loadingFinished', (params, from) => {
      if (from === session)
        sizes.set(String(params.requestId), Number(params.encodedDataLength) || 0);
    }),
  ];
  return () => {
    for (const off of offs) off();
    let total = 0;
    let js = 0;
    let media = 0;
    let largest: { name: string; kb: number } | null = null;
    for (const [id, bytes] of sizes) {
      const info = types.get(id);
      if (!info) continue;
      if (info.type === 'Media') {
        media += bytes;
        continue;
      }
      total += bytes;
      if (info.type === 'Script') js += bytes;
      if (info.type === 'Image' && (!largest || kb(bytes) > largest.kb)) {
        const name = info.url.split('/').pop()?.split('?')[0] ?? 'image';
        largest = { name: name.replace(/[^\w.-]/g, '').slice(0, 60), kb: kb(bytes) };
      }
    }
    return { totalKb: kb(total), jsKb: kb(js), mediaKb: kb(media), largestImage: largest };
  };
}

function weightFindings(label: string, w: Weight, budgets: ProjectConfig['budgets']): Finding[] {
  const out: Finding[] = [];
  const note = (text: string, fix: string): Finding => ({
    area: 'PAGE',
    weight: 20,
    advisory: true,
    text: `${label}: ${text}`,
    fix,
  });
  if (w.jsKb > budgets.jsKb) {
    out.push(
      note(
        `${w.jsKb} KB of JavaScript at load (budget ${budgets.jsKb} KB)`,
        'load heavy effects (3D, carousels, animation plug-ins) only where and when they are used',
      ),
    );
  }
  if (w.totalKb > budgets.pageKb) {
    out.push(
      note(
        `${w.totalKb} KB downloaded at load, not counting video (budget ${budgets.pageKb} KB)`,
        'lazy-load images below the first screen and serve them at the size they are shown',
      ),
    );
  }
  if (w.largestImage && w.largestImage.kb > budgets.imageKb) {
    out.push(
      note(
        `largest image is ${w.largestImage.name}, ${w.largestImage.kb} KB (budget ${budgets.imageKb} KB)`,
        'export it at the displayed size in a modern format (AVIF or WebP)',
      ),
    );
  }
  return out;
}

/** Screen by screen down the page at phone width, as a thumb would scroll it. */
/**
 * Clashes seen in the samples taken while the page was still moving. One sample can catch a
 * layer that is only passing through; two or more means the overlap persists through the
 * motion, which is the mid-scroll / mid-animation defect the settled frames cannot see.
 */
export function midMotionClashes(samples: string[][]): string[] {
  const counts = new Map<string, number>();
  for (const sample of samples) {
    for (const c of new Set(sample)) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
    .slice(0, 8);
}

async function storyboard(
  browser: Browser,
  url: string,
  width: number,
  label: string,
  dir: string,
  settleMs: number,
): Promise<{ frames: Frame[]; findings: Finding[] }> {
  const session = await openPage(browser);
  const frames: Frame[] = [];
  const candidates = new Map<string, number[]>();
  const late = new Set<string>();
  const readable = new Set<string>();
  const clash = new Set<string>();
  const midClash = new Set<string>();
  let pendingMid: string[] = [];
  try {
    await load(browser, session, url, width, settleMs);
    for (let i = 0; i < 18; i++) {
      type FrameFacts = {
        stuck: string[];
        seen: string[];
        clash: string[];
        y: number;
        viewHeight: number;
        height: number;
      };
      let facts = await evaluate<FrameFacts>(browser, session, FRAME);
      if (facts.stuck.length) {
        // A reveal that is merely slow is not a defect: look again before calling it stuck.
        await wait(1500);
        const again = await evaluate<FrameFacts>(browser, session, FRAME);
        facts = { ...again, stuck: again.stuck.filter((t) => facts.stuck.includes(t)) };
      }
      // Scrolling that no longer moves what the visitor sees has reached the end.
      if (i > 0 && facts.y === frames.at(-1)?.y) break;
      const file = await screenshot(
        browser,
        session,
        path.join(dir, `${slugOf(label)}-scroll-${String(i).padStart(2, '0')}.jpg`),
        'jpeg',
        { x: 0, y: facts.y, width, height: facts.viewHeight },
      );
      const midHere = pendingMid;
      pendingMid = [];
      frames.push({
        file,
        y: facts.y,
        issues: [
          ...facts.clash.map((c) => `text over text: ${c}`),
          ...midHere.map((c) => `text over text while moving: ${c}`),
        ],
      });
      for (const c of facts.clash) clash.add(c);
      for (const t of facts.seen) readable.add(t);
      for (const t of facts.stuck) candidates.set(t, [...(candidates.get(t) ?? []), i]);
      if (facts.y + facts.viewHeight >= facts.height - 2) break;
      await browser
        .send(
          'Input.synthesizeScrollGesture',
          { x: Math.round(width / 2), y: 600, yDistance: -700, speed: 1600 },
          session,
          30_000,
        )
        .catch(() => evaluate(browser, session, 'window.scrollBy(0, 700)'));
      // Sample while the page is still moving: an overlap that exists only mid-scroll or
      // mid-animation has resolved by the time the next frame is measured, so look now.
      const samples: string[][] = [];
      for (let s = 0; s < 4; s++) {
        const mid = await evaluate<FrameFacts>(browser, session, FRAME).catch(() => null);
        if (mid) samples.push(mid.clash);
        await wait(280);
      }
      pendingMid = midMotionClashes(samples);
      for (const c of pendingMid) midClash.add(c);
      await wait(600);
    }
    // Scroll each remaining candidate to the middle of the screen and wait: what the finding claims.
    const unseen = [...candidates.keys()].filter((t) => !readable.has(t));
    if (unseen.length) {
      const verdict = await evaluate<{ stuck: string[]; late: string[] }>(
        browser,
        session,
        verifyStuckScript(unseen),
      );
      for (const t of unseen) if (!verdict.stuck.includes(t)) readable.add(t);
      for (const t of verdict.late) late.add(t);
    }
  } finally {
    await browser.closePage(session);
  }
  // A text is stuck only if it was never readable on any screen: a hero that swaps one line for
  // another while you scroll hides the second line on the first screen by design.
  const stuck = new Set([...candidates.keys()].filter((t) => !readable.has(t)));
  for (const t of stuck) {
    for (const i of candidates.get(t) ?? [])
      frames[i]?.issues.push(`still invisible on screen: "${t}"`);
  }
  const findings: Finding[] = [];
  if (late.size) {
    findings.push({
      area: 'DESIGN',
      weight: 45,
      advisory: true,
      text: `${label}: ${late.size} text${late.size > 1 ? 's are' : ' is'} still faint in the middle of the screen and light${late.size > 1 ? '' : 's'} up only further up — ${[
        ...late,
      ]
        .slice(0, 4)
        .map((t) => `"${t}"`)
        .join(', ')}`,
      fix: 'finish the reveal by the time the text reaches the middle of the screen, where a reader stops',
    });
  }
  if (clash.size) {
    findings.push({
      area: 'DESIGN',
      weight: 93,
      text: `${label}: while scrolling, text is drawn over other text — ${[...clash].slice(0, 4).join('; ')}`,
      fix: 'give the covering layer an opaque background, or stop the layers sharing the same space at this point of the scroll',
    });
  }
  if (midClash.size) {
    findings.push({
      area: 'DESIGN',
      weight: 93,
      text: `${label}: text overlaps only while the page is moving (mid-scroll or mid-animation) — ${[
        ...midClash,
      ]
        .slice(0, 4)
        .join('; ')}`,
      fix: 'give the moving layer an opaque background or its own space during the animation; an overlap that exists only in motion still covers what the visitor is reading',
    });
  }
  if (stuck.size) {
    findings.push({
      area: 'DESIGN',
      weight: 90,
      text: `${label}: ${stuck.size} text${stuck.size > 1 ? 's stay' : ' stays'} invisible after scrolling to ${stuck.size > 1 ? 'them' : 'it'} and waiting — ${[
        ...stuck,
      ]
        .slice(0, 4)
        .map((t) => `"${t}"`)
        .join(', ')}`,
      fix: 'start text visible and let the effect decorate it; a reveal that never fires leaves the visitor with a blank space',
    });
  }
  return { frames, findings };
}

type TextState = {
  total: number;
  chars: number;
  hidden: number;
  hiddenChars: number;
  sample: string[];
};

/** Reduced motion on, scrolled through: everything should be readable without any animation. */
async function reducedMotion(
  browser: Browser,
  url: string,
  width: number,
  label: string,
  settleMs: number,
) {
  const session = await openPage(browser);
  try {
    await browser.send(
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
      session,
    );
    await load(browser, session, url, width, settleMs);
    const height = await evaluate<number>(
      browser,
      session,
      'document.documentElement.scrollHeight',
    );
    for (let y = 0; y < Math.min(height, 40_000); y += 700) {
      await evaluate(browser, session, `window.scrollTo(0, ${y})`);
      await wait(250);
    }
    await wait(800);
    const state = await evaluate<TextState>(browser, session, TEXT_STATE);
    if (state.hidden >= 3 && state.hidden / Math.max(1, state.total) >= 0.02) {
      return [
        {
          area: 'DESIGN' as const,
          weight: 88,
          text: `${label}: with reduced motion on, ${state.hidden} of ${state.total} texts stay invisible after scrolling through the page — ${state.sample
            .slice(0, 3)
            .map((t) => `"${t}"`)
            .join(', ')}`,
          fix: 'under prefers-reduced-motion: reduce, show content in its final state with no reveal',
        },
      ];
    }
    return [];
  } finally {
    await browser.closePage(session);
  }
}

/** Scripts off: on a page whose HTML already holds the content, a failed script must not hide it. */
async function scriptsOff(
  browser: Browser,
  url: string,
  width: number,
  label: string,
): Promise<{ findings: Finding[]; applicable: boolean }> {
  const session = await openPage(browser);
  try {
    await browser.send('Emulation.setScriptExecutionDisabled', { value: true }, session);
    await load(browser, session, url, width, 800);
    const state = await evaluate<TextState>(browser, session, TEXT_STATE);
    // A page drawn by scripts (a single-page app) has nothing to show without them, by design.
    if (state.chars < 300) return { findings: [], applicable: false };
    if (state.hidden >= 3 && (state.hidden / state.total >= 0.05 || state.hiddenChars >= 400)) {
      return {
        applicable: true,
        findings: [
          {
            area: 'DESIGN',
            weight: 89,
            text: `${label}: the page's HTML has the content, but with scripts off or failing ${state.hidden} of ${state.total} texts stay invisible — ${state.sample
              .slice(0, 3)
              .map((t) => `"${t}"`)
              .join(', ')}`,
            fix: 'hide content for an animation only from a script that has already started, never from the stylesheet alone',
          },
        ],
      };
    }
    return { findings: [], applicable: true };
  } finally {
    await browser.closePage(session);
  }
}

async function auditPage(
  browser: Browser,
  origin: string,
  pagePath: string,
  options: AuditOptions,
  viewports: number[],
  notMeasured: Set<string>,
): Promise<PageAudit> {
  const url = origin + pagePath;
  const label = pagePath;
  const phone = phoneWidth(viewports);
  const audit: PageAudit = {
    path: pagePath,
    shots: [],
    frames: [],
    findings: [],
    weight: null,
    links: [],
    controls: [],
  };
  const seen = new Set<string>();
  const add = (findings: Finding[]) => {
    for (const f of findings) {
      if (seen.has(f.text)) continue;
      seen.add(f.text);
      audit.findings.push(f);
    }
  };

  let introMs = 0;
  const session = await openPage(browser);
  try {
    // The main phone width first: everything a phone user meets is measured there.
    const order = [phone, ...viewports.filter((w) => w !== phone)];
    for (const width of order) {
      const isPhone = width === phone;
      const stopErrors = isPhone ? watchErrors(browser, session) : null;
      const stopWeight = isPhone ? watchWeight(browser, session) : null;
      await load(browser, session, url, width, isPhone ? 1500 : 900);
      if (stopWeight) {
        audit.weight = stopWeight();
        add(weightFindings(label, audit.weight, options.config.budgets));
      }
      const covered = isPhone || width >= 1200;
      const { measured, blocked } = covered
        ? await measureSettled(browser, session, isPhone ? 1500 : 900)
        : {
            measured: await evaluate<Parameters<typeof measureFindings>[1]>(
              browser,
              session,
              MEASURE_SCRIPT,
            ),
            blocked: null,
          };
      if (isPhone && blocked) introMs = blocked.lifted ? blocked.seconds * 1000 : 0;
      if (isPhone) add(blockedFinding(label, blocked));
      if (isPhone) add(formFindings(label, await evaluate<FormFacts>(browser, session, FORMS)));
      add(
        measureFindings(isPhone ? label : `${label} at ${width}px`, measured, {
          width,
          targets: isPhone,
          covered,
        }),
      );
      audit.shots.push({
        width,
        file: await screenshot(
          browser,
          session,
          path.join(options.outDir, `${slugOf(label)}-${width}.png`),
          'png',
          firstScreen(width),
        ),
      });
      if (isPhone || width >= 1200) {
        const facts = await evaluate<DesignFacts>(browser, session, DESIGN);
        const fonts = isPhone ? await drawnFonts(browser, session, facts) : [];
        add(
          designFindings(label, facts, fonts)
            // The storyboard and the scripts-off pass measure hidden text precisely; skip the rough count.
            .filter((f) => !(options.deep && f.text.includes('invisible until a script')))
            // Arabic, palette and hidden-text facts are the same at every width: report them once.
            .filter((f) => isPhone || /drawn over other text|cut off by its own box/.test(f.text))
            .map((f) =>
              isPhone ? f : { ...f, text: f.text.replace(`${label}:`, `${label} at ${width}px:`) },
            ),
        );
      }
      if (isPhone) {
        await evaluate(browser, session, 'window.scrollTo(0, 0)');
        add(await axeFindings(browser, session, label));
        const drafts = await evaluate<string[]>(
          browser,
          session,
          draftsScript(options.config.knownDrafts),
        );
        if (drafts.length) {
          add([
            {
              area: 'DESIGN',
              weight: 35,
              advisory: true,
              text: `${label}: draft or placeholder text a visitor can read — ${drafts
                .slice(0, 4)
                .map((d) => `"${d}"`)
                .join(', ')}`,
              fix: 'list it as waiting for approval (or add it to knownDrafts in .doyen/project.json); never replace it with an invented value',
            },
          ]);
        }
        const meta = await evaluate<MetaFacts>(browser, session, META);
        add(metaFindings(label, meta));
        const links = await evaluate<{ paths: string[]; dead: string[] }>(browser, session, LINKS);
        audit.links = links.paths;
        if (links.dead.length) {
          add([
            {
              area: 'PAGE',
              weight: 70,
              text: `${label}: ${links.dead.length} link${links.dead.length > 1 ? 's go' : ' goes'} nowhere (empty, "#" or javascript: href) — ${links.dead.slice(0, 4).join(', ')}`,
              fix: 'point each link at its real destination, or make it a <button> that does something',
            },
          ]);
        }
        if (stopErrors) add(errorFinding(label, stopErrors()));
      }
    }
  } finally {
    await browser.closePage(session);
  }

  if (options.deep) {
    options.log(`  ${label}: scroll storyboard`);
    const settle = 1500 + introMs;
    const board = await storyboard(browser, url, phone, label, options.outDir, settle);
    audit.frames = board.frames;
    add(board.findings);
    options.log(`  ${label}: controls, state by state`);
    try {
      audit.controls = await controlStates(browser, url, phone, label, options.outDir);
      add(controlFindings(label, audit.controls));
    } catch {
      notMeasured.add('control states (the browser could not force them on this page)');
    }
    options.log(`  ${label}: reduced motion and scripts off`);
    add(await reducedMotion(browser, url, phone, label, settle));
    const off = await scriptsOff(browser, url, phone, label);
    add(off.findings);
    if (!off.applicable)
      notMeasured.add(
        'scripts-off pass (the page is drawn by scripts, so there is nothing to show without them)',
      );
  }
  return audit;
}

/** HTML files in the built site, to tell a multi-page site (links can be checked) from a single-page app. */
function htmlPages(dir: string): Set<string> {
  const found = new Set<string>();
  const walk = (d: string, depth: number) => {
    if (depth > 8 || found.size > 5000) return;
    for (const name of readdirSync(d)) {
      if (name.startsWith('.') || name === 'node_modules') continue;
      const full = path.join(d, name);
      const info = statSync(full);
      if (info.isDirectory()) walk(full, depth + 1);
      else if (name.endsWith('.html'))
        found.add('/' + path.relative(dir, full).split(path.sep).join('/'));
    }
  };
  walk(dir, 0);
  return found;
}

function routeExists(pages: Set<string>, pathname: string): boolean {
  let p = decodeURIComponent(pathname);
  if (!p.startsWith('/')) p = '/' + p;
  if (path.extname(p) && !p.endsWith('.html')) return true; // an asset, not a page
  if (pages.has(p)) return true;
  if (p.endsWith('/')) return pages.has(p + 'index.html');
  return pages.has(p + '.html') || pages.has(p + '/index.html');
}

export async function runAudit(options: AuditOptions): Promise<AuditResult> {
  const started = Date.now();
  const { root, config, env } = options;
  const result: AuditResult = {
    root,
    siteDir: null,
    build: 'none',
    pages: [],
    findings: staticChecks(root),
    notMeasured: [],
    viewports: config.viewports,
    seconds: 0,
  };
  const notMeasured = new Set<string>([
    'performance in the field (lab load only, unthrottled)',
    'user journeys',
  ]);
  const finish = () => {
    result.notMeasured = [...notMeasured];
    result.seconds = Math.round((Date.now() - started) / 1000);
    return result;
  };
  mkdirSync(options.outDir, { recursive: true, mode: 0o700 });

  // DESIGN.md lint (google-labs-code/design.md), when the project has a DESIGN.md.
  const designMd = await designMdFindings(root, env);
  if (designMd.file && designMd.findings === null) {
    notMeasured.add(
      `DESIGN.md lint (add @google/design.md@${DESIGN_MD_VERSION} as a devDependency — doyen runs the local binary and never auto-installs; or set DOYEN_DESIGN_MD_BIN)`,
    );
  } else if (designMd.findings) {
    result.findings.push(...designMd.findings);
  }

  // 1. The site to look at. A fresh build by default: after an edit, the old build shows old pages.
  let dir: string | null;
  if (options.siteAsIs) {
    if (!existsSync(path.join(options.siteAsIs, 'index.html'))) {
      notMeasured.add(`the site — ${path.relative(root, options.siteAsIs)} has no index.html`);
      return finish();
    }
    dir = options.siteAsIs;
    result.build = 'prebuilt';
  } else if (!options.build) {
    dir = outputDir(root, true) ?? outputDir(root, false);
    result.build = 'prebuilt';
  } else if (buildScript(root) !== null && freshBuild(root)) {
    dir = outputDir(root, true);
    result.build = 'prebuilt';
  } else if (buildScript(root) !== null) {
    if (!hasBuildConsent(root, env)) {
      result.build = 'skipped';
      notMeasured.add(
        'the site — building runs this project’s own scripts and has not been approved (approve the doyen prompt, or set DOYEN_TRUST_BUILD=1)',
      );
      return finish();
    }
    if (!existsSync(path.join(root, 'node_modules'))) {
      result.build = 'skipped';
      notMeasured.add('the site — dependencies are not installed (doyen never installs them)');
      return finish();
    }
    options.log('building…');
    const built = await buildProject(root, env);
    if (!built.ok) {
      result.build = 'failed';
      result.findings.push({
        area: 'BUILD',
        weight: 400,
        text: `the build failed:\n${built.tail}`,
        fix: 'fix the first error above; nothing else can be checked until the project builds',
      });
      return finish();
    }
    result.build = 'ok';
    dir = outputDir(root, true);
  } else dir = outputDir(root, false);
  if (!dir) {
    notMeasured.add(
      'the site — no index.html in dist/, build/ or out/ (set siteDir in .doyen/project.json)',
    );
    return finish();
  }
  result.siteDir = dir;
  if (result.build === 'ok') result.findings.push(...bundleScan(root, dir));
  result.findings.push(...cssFindings(dir, config.cssAccepted));
  result.findings.push(...assetFindings(dir, config.approvedAssets));

  const executable = findBrowser(env);
  if (!executable) {
    notMeasured.add(
      'every page check — no Chromium or Chrome found (set DOYEN_CHROME); nothing is downloaded',
    );
    return finish();
  }

  // 2. The pages.
  const pages = htmlPages(dir);
  const multiPage = pages.size > 1;
  const queue = [
    ...new Set(options.pages.length ? options.pages : config.pages.length ? config.pages : ['/']),
  ];
  const served = await serve(dir);
  const browser = new Browser(executable);
  const linkedFrom = new Map<string, Set<string>>();
  try {
    for (let i = 0; i < queue.length && i < options.maxPages; i++) {
      const pagePath = queue[i]!;
      options.log(`page ${i + 1}: ${pagePath}`);
      try {
        const page = await auditPage(
          browser,
          served.origin,
          pagePath,
          options,
          config.viewports,
          notMeasured,
        );
        result.pages.push(page);
        for (const link of page.links) {
          if (!linkedFrom.has(link)) linkedFrom.set(link, new Set());
          linkedFrom.get(link)!.add(pagePath);
          if (
            options.crawl &&
            multiPage &&
            routeExists(pages, link) &&
            !link.match(/\.[a-z0-9]+$/i)
          ) {
            if (!queue.includes(link)) queue.push(link);
          }
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message.split('\n')[0] : 'unknown error';
        notMeasured.add(
          `${pagePath} — the browser check stopped (${String(reason).slice(0, 120)})`,
        );
      }
    }
    if (queue.length > options.maxPages) {
      notMeasured.add(
        `${queue.length - options.maxPages} more linked pages (raise --max-pages to include them)`,
      );
    }
  } finally {
    await browser.close();
    await served.close();
  }

  // 3. Links between pages. Only a multi-page build can be checked file by file.
  if (multiPage) {
    const broken = [...linkedFrom].filter(([link]) => !routeExists(pages, link));
    if (broken.length) {
      result.findings.push({
        area: 'PAGE',
        weight: 85,
        text: `${broken.length} internal link${broken.length > 1 ? 's lead' : ' leads'} to a page that does not exist — ${broken
          .slice(0, 6)
          .map(([link, from]) => `${link} (from ${[...from].slice(0, 2).join(', ')})`)
          .join('; ')}`,
        fix: 'create the page, point the link at the page that exists, or remove the link',
      });
    }
  } else
    notMeasured.add(
      'links between pages (a single-page app has one HTML file; its routes are checked only when listed as pages)',
    );

  // 4. The design anti-pattern pass (impeccable detect), telemetry always off. Runs last so a
  // slow network never hides the page checks.
  if (options.impeccable !== false) {
    const target = dir ?? root;
    options.log('impeccable detect (telemetry off)');
    const findings = await runImpeccable(root, target, env);
    if (findings === null) {
      notMeasured.add(
        'impeccable detect (add impeccable as a devDependency — doyen runs the local binary and never auto-installs; or set DOYEN_IMPECCABLE_BIN)',
      );
    } else {
      result.findings.push(...findings);
    }
  }
  return finish();
}
