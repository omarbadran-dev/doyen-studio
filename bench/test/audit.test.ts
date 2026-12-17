import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { runAudit, type AuditResult } from '../../plugin/check/audit.ts';
import { auditExitCode, renderAuditText } from '../../plugin/check/audit-report.ts';
import { findBrowser } from '../../plugin/check/cdp.ts';
import { loadConfig } from '../../plugin/check/config.ts';

const put = (root: string, file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};

describe('project settings', () => {
  it('keeps what is valid and says what it ignored', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-config-'));
    put(
      root,
      '.doyen/project.json',
      JSON.stringify({
        siteDir: '../elsewhere',
        pages: ['/en/', 'https://evil.test/', '/ar/'],
        viewports: [390, 5000, 1440],
        budgets: { jsKb: 300, pageKb: -1 },
        fonts: ['Jost', '<script>'],
        knownDrafts: ['+971 50 000 0000'],
      }),
    );
    const { config, problems } = loadConfig(root);
    expect(config.siteDir).toBeUndefined();
    expect(config.pages).toEqual(['/en/', '/ar/']);
    expect(config.viewports).toEqual([390, 1440]);
    expect(config.budgets).toEqual({ jsKb: 300, pageKb: 1000, imageKb: 250 });
    expect(config.fonts).toEqual(['Jost']);
    expect(config.knownDrafts).toEqual(['+971 50 000 0000']);
    expect(problems.join(' ')).toMatch(/outside the project/);
    expect(problems.join(' ')).toMatch(/not same-site paths/);
  });

  it('falls back to defaults when the file is broken', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-config-'));
    put(root, '.doyen/project.json', '{ not json');
    const { config, problems } = loadConfig(root);
    expect(config.viewports).toEqual([320, 390, 768, 1440]);
    expect(problems[0]).toMatch(/not valid JSON/);
  });
});

// One small site with every defect class seen on a real client build, and one clean page.
const PARAGRAPHS = Array.from(
  { length: 3 },
  (_, i) =>
    `<p class="reveal">Revealed paragraph ${i + 1}: unhurried appointments, careful hands and prices you can see before you book.</p>`,
).join('\n');
const MOTION_BUG = Array.from(
  { length: 3 },
  (_, i) =>
    `<p class="rm-bug">Reduced motion paragraph ${i + 1}, which only appears when motion is allowed.</p>`,
).join('\n');

const HOME = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Fixture</title>
<style>
  :root { --ink: #1f2933; --paper: #ffffff; --accent: #0f766e; --line: #d9e2e1; }
  body { margin: 0; font: 18px/1.5 system-ui, sans-serif; color: var(--ink); background: var(--paper); }
  main { padding: 16px; }
  a, button { display: inline-flex; min-height: 48px; min-width: 48px; align-items: center; }
  #intro { position: fixed; inset: 0; background: var(--paper); z-index: 10; }
  #intro span { display: block; margin: 40vh auto; width: 60px; height: 4px; background: var(--accent); }
  .stack { position: relative; height: 160px; margin: 24px 0; }
  .card { position: absolute; inset: 0; padding: 12px; }
  .card.top { background: rgba(255, 255, 255, 0.4); }
  .reveal, .rm-bug { opacity: 0; transition: opacity 0.2s; }
  .reveal.in, .rm-bug.in { opacity: 1; }
  .never { opacity: 0; }
  .spacer { height: 900px; }
  #drift-target { position: fixed; top: 140px; left: 16px; margin: 0; z-index: 1; }
  #drifter { position: fixed; top: 120px; left: 8px; padding: 12px; margin: 0; z-index: 2;
    background: rgba(255, 255, 255, 0.4); transform: translateY(-260px); }
  @keyframes drift-in {
    0% { transform: translateY(-260px); }
    15% { transform: translateY(0); }
    95% { transform: translateY(0); }
    100% { transform: translateY(-260px); }
  }
</style></head><body>
<div id="intro"><span></span></div>
<h2 id="drift-target">Drift target heading</h2>
<div id="drifter"><p>Drifting overlay text</p></div>
<main>
  <h1>Fixture clinic</h1>
  <p>Lorem ipsum dolor sit amet: this paragraph was never replaced with real copy.</p>
  <a href="/about/">About us</a> <a href="/missing/">Prices</a> <a>Learn more</a>
  ${PARAGRAPHS}
  ${MOTION_BUG}
  <div class="spacer"></div>
  <div class="stack">
    <div class="card"><p>Bottom card text</p></div>
    <div class="card top"><p>Top card text</p></div>
  </div>
  <p class="never">Never shown text</p>
  <div class="spacer"></div>
</main>
<script>
  setTimeout(() => document.getElementById('intro').remove(), 1800);
  for (const el of document.querySelectorAll('.reveal')) el.classList.add('in');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const el of document.querySelectorAll('.rm-bug')) el.classList.add('in');
  }
  // The drifter only crosses the heading while the page moves; at rest it is off-screen.
  let drifted = false;
  addEventListener('scroll', () => {
    if (drifted || scrollY < 10) return;
    drifted = true;
    document.getElementById('drifter').style.animation = 'drift-in 3.5s linear';
  }, { passive: true });
</script>
</body></html>`;

const ABOUT = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>About</title>
<meta name="description" content="About the clinic: appointments, so nobody waits.">
<meta property="og:title" content="About the clinic">
<meta property="og:description" content="We see patients by appointment so nobody waits.">
<meta property="og:image" content="https://example.test/og.png">
<meta property="og:url" content="https://example.test/about/">
<meta name="twitter:card" content="summary_large_image">
<style>:root { --ink: #1f2933; --paper: #ffffff; } body { margin: 0; padding: 16px; font: 18px/1.5 system-ui, sans-serif; color: var(--ink); background: var(--paper); }
a { display: inline-flex; min-height: 48px; align-items: center; }</style></head>
<body><main><h1>About the clinic</h1><p>We see patients by appointment so nobody waits.</p><a href="/">Home</a></main></body></html>`;

describe('mid-motion clash sampling', () => {
  it('keeps only overlaps seen in at least two samples while the page was moving', async () => {
    const { midMotionClashes } = await import('../../plugin/check/audit.ts');
    expect(midMotionClashes([['a', 'b'], ['a'], ['a', 'c']])).toEqual(['a']);
    expect(midMotionClashes([['a'], ['b']])).toEqual([]);
    expect(midMotionClashes([])).toEqual([]);
    // Duplicates inside one sample count once: a single sample never reports.
    expect(midMotionClashes([['a', 'a']])).toEqual([]);
    // The list is capped at eight.
    const repeated = Array.from({ length: 12 }, () => [
      'c0',
      ...Array.from({ length: 10 }, (_, i) => `c${i + 1}`),
    ]);
    expect(midMotionClashes(repeated).length).toBeLessThanOrEqual(8);
  });
});

describe.skipIf(!findBrowser())('design audit on a real browser', () => {
  let result: AuditResult;
  const texts = () => [...result.findings, ...result.pages.flatMap((p) => p.findings)];
  const find = (pattern: RegExp) => texts().find((f) => pattern.test(f.text));

  beforeAll(async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-audit-'));
    put(root, 'site/index.html', HOME);
    put(root, 'site/about/index.html', ABOUT);
    const { config } = loadConfig(root);
    config.viewports = [390, 1440];
    result = await runAudit({
      root,
      config,
      pages: ['/', '/about/'],
      crawl: false,
      maxPages: 2,
      deep: true,
      siteAsIs: path.join(root, 'site'),
      build: false,
      impeccable: false,
      outDir: path.join(root, 'audit'),
      env: process.env,
      log: () => {},
    });
  }, 180_000);

  it('measures an intro by how long it blocks, as a note', () => {
    const intro = find(/opening layer \(div#intro\) covers every control for about/);
    expect(intro?.advisory).toBe(true);
    expect(texts().some((f) => /controls? cannot be tapped/.test(f.text))).toBe(false);
  });

  it('catches text showing through a see-through layer while scrolling', () => {
    expect(find(/"Bottom card text" shows through "Top card text"/)?.advisory).toBeUndefined();
  });

  it('catches an overlap that exists only while the page is moving', () => {
    const mid = find(/only while the page is moving/);
    expect(mid?.text).toContain('"Drift target heading" shows through "Drifting overlay text"');
    expect(mid?.advisory).toBeUndefined();
  });

  it('catches text that never becomes visible, and nothing that does', () => {
    const stuck = find(/stays? invisible after scrolling/);
    expect(stuck?.text).toContain('Never shown text');
    expect(stuck?.text).not.toContain('Revealed paragraph');
  });

  it('catches content hidden by the stylesheet when scripts fail', () => {
    expect(find(/with scripts off or failing \d+ of \d+ texts stay invisible/)?.text).toContain(
      'Revealed paragraph',
    );
  });

  it('catches content that reduced motion never shows', () => {
    expect(find(/with reduced motion on, \d+ of \d+ texts stay invisible/)?.text).toContain(
      'Reduced motion paragraph',
    );
  });

  it('reports draft text as a note and dead and broken links as problems', () => {
    expect(find(/draft or placeholder text/)?.advisory).toBe(true);
    expect(find(/link goes nowhere/)?.text).toContain('Learn more');
    expect(find(/to a page that does not exist/)?.text).toContain('/missing/ (from /)');
  });

  it('flags a page with no Open Graph tags, and not the page that has them', () => {
    expect(find(/link preview is incomplete/)?.text).toContain('og:title');
    const about = result.pages.find((p) => p.path === '/about/');
    expect(about?.findings.some((f) => /link preview is incomplete/.test(f.text))).toBe(false);
  });

  it('leaves the clean page clean and writes a short summary', () => {
    const about = result.pages.find((p) => p.path === '/about/');
    expect(about?.findings.filter((f) => !f.advisory)).toEqual([]);
    expect(about?.shots.map((s) => s.width)).toEqual([390, 1440]);
    expect(result.pages[0]?.frames.length).toBeGreaterThan(1);
    expect(auditExitCode(result)).toBe(1);
    const text = renderAuditText(result, '/tmp/report.html');
    expect(text.split('\n')[0]).toMatch(
      /^doyen audit: \d+ problems · \d+ notes? · 2 pages × 390\/1440px/,
    );
    expect(text).toContain('report with screenshots: /tmp/report.html');
  });
});

describe.skipIf(!findBrowser())('a short page that is wider than the phone', () => {
  it('shows the true first screen and one storyboard frame, not blank ones', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-audit-wide-'));
    put(
      root,
      'site/index.html',
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;font:16px system-ui}header{background:#0f766e;color:#fff;padding:16px}td{padding:8px 40px;white-space:nowrap}</style></head>
<body><header>Clinic</header><main><h1>Prices</h1><table><tr><td>Cleaning</td><td>EGP 600</td><td>45 minutes</td><td>Every 6 months</td></tr></table>
<input aria-label="Email" placeholder="Email address" style="font-size:16px;min-height:48px"></main></body></html>`,
    );
    const { config } = loadConfig(root);
    config.viewports = [390];
    const result = await runAudit({
      root,
      config,
      pages: ['/'],
      crawl: false,
      maxPages: 1,
      deep: true,
      siteAsIs: path.join(root, 'site'),
      build: false,
      impeccable: false,
      outDir: path.join(root, 'audit'),
      env: process.env,
      log: () => {},
    });
    const page = result.pages[0]!;
    expect(page.findings.map((f) => f.text).join('\n')).toContain('scrolls sideways');
    // The layout grows below the content; the storyboard stops where the content ends.
    expect(page.frames.map((f) => f.y)).toEqual([0]);
    expect(page.findings.map((f) => f.text).join('\n')).toContain('no visible label');
  }, 90_000);
});
