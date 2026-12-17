/**
 * The look of every page Doyen writes (dashboard, audit report, refs report), from the approved
 * Knowing Eye identity: ivory paper, ink, one vermilion accent. Local system fonts only, so a
 * report opens offline and never calls out to a font host. Phone first: one column at 360px.
 */

export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** The eye mark, redrawn as a small vector for interfaces; the artwork in docs/assets is the source. */
export function eyeMark(size = 28, label = ''): string {
  const a11y = label ? `role="img" aria-label="${escapeHtml(label)}"` : 'aria-hidden="true"';
  return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y}><path fill="var(--ink)" d="M6 62C4 36 26 8 62 8c20 0 32 8 30 19-2 10-14 12-26 11C46 36 22 42 6 62Z"/><path fill="var(--ink)" d="M94 38c2 26-20 54-56 54C18 92 6 84 8 73c2-10 14-12 26-11 20 2 44-4 60-24Z"/><circle cx="56" cy="48" r="6.5" fill="var(--accent)"/></svg>`;
}

export const THEME_CSS = `
:root {
  color-scheme: light;
  --paper: #fcfaf6; --surface: #ffffff; --sunk: #f4f0e9;
  --ink: #211e1c; --muted: #665e58; --line: #e2dbd1; --line-strong: #c9c0b5;
  --accent: #be351c; --accent-soft: #fbe9e4;
  --problem: #a8231a; --problem-soft: #fbeae8;
  --note: #855a0c; --note-soft: #fbf2dc;
  --ok: #2c6b47; --ok-soft: #e6f2ea;
  --radius: 14px; --gutter: 16px;
  --sans: "Noto Sans", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif;
  --serif: "Noto Serif", "Source Serif 4", Georgia, serif;
  --mono: "JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --paper: #171614; --surface: #211f1c; --sunk: #1c1a18;
    --ink: #f4efe6; --muted: #bdb5aa; --line: #34312c; --line-strong: #4a4640;
    --accent: #e4583c; --accent-soft: #3a1d16;
    --problem: #f0776a; --problem-soft: #3a1b18;
    --note: #e7b45a; --note-soft: #33280f;
    --ok: #7fc79c; --ok-soft: #173023;
  }
}
:root[data-theme="dark"] {
  color-scheme: dark;
  --paper: #171614; --surface: #211f1c; --sunk: #1c1a18;
  --ink: #f4efe6; --muted: #bdb5aa; --line: #34312c; --line-strong: #4a4640;
  --accent: #e4583c; --accent-soft: #3a1d16;
  --problem: #f0776a; --problem-soft: #3a1b18;
  --note: #e7b45a; --note-soft: #33280f;
  --ok: #7fc79c; --ok-soft: #173023;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 var(--sans); }
a { color: inherit; text-decoration-color: var(--accent); text-underline-offset: 3px; }
a:hover { color: var(--accent); }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
code, .mono { font-family: var(--mono); font-size: 0.88em; }
.wrap { max-width: 1120px; margin: 0 auto; padding: 0 var(--gutter); }

.top { border-bottom: 1px solid var(--line); background: var(--paper); }
.top .wrap { display: flex; align-items: center; gap: 12px; min-height: 64px; flex-wrap: wrap; padding-block: 10px; }
.brand { display: flex; align-items: center; gap: 10px; text-decoration: none; }
.brand b { font: 600 22px/1 var(--serif); letter-spacing: -0.5px; }
.top .where { color: var(--muted); font-size: 14px; margin-inline-start: auto; }

.hero { padding: 28px 0 8px; }
.eyebrow { color: var(--muted); font-size: 14px; letter-spacing: 0.02em; margin: 0 0 6px; }
h1 { font: 600 clamp(26px, 6vw, 38px)/1.15 var(--sans); letter-spacing: -0.02em; margin: 0 0 8px; }
h2 { font-size: 20px; line-height: 1.3; margin: 0; }
h3 { font-size: 16px; margin: 20px 0 10px; }
.lede { color: var(--muted); margin: 0; max-width: 70ch; }

.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 20px 0 8px; }
.stat { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px 16px; }
.stat .n { font: 600 28px/1.1 var(--sans); display: block; }
.stat .l { color: var(--muted); font-size: 14px; }
.stat.problem .n { color: var(--problem); } .stat.note .n { color: var(--note); } .stat.ok .n { color: var(--ok); }

section.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 18px; margin: 16px 0; }
.card-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
.card-head .meta { color: var(--muted); font-size: 14px; margin-inline-start: auto; }
.meta { color: var(--muted); font-size: 14px; }
.empty { color: var(--muted); margin: 0; }

.badge { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 2px 10px; font-size: 13px; font-weight: 600; white-space: nowrap; border: 1px solid transparent; }
.badge.problem { color: var(--problem); background: var(--problem-soft); }
.badge.note { color: var(--note); background: var(--note-soft); }
.badge.ok { color: var(--ok); background: var(--ok-soft); }
.badge.plain { color: var(--muted); border-color: var(--line-strong); font-weight: 500; }
.badge.accent { color: var(--accent); background: var(--accent-soft); }

.list { list-style: none; margin: 0; padding: 0; }
.list > li { border-top: 1px solid var(--line); padding: 12px 0; }
.list > li:first-child { border-top: 0; padding-top: 0; }
.row { display: flex; gap: 10px; align-items: flex-start; flex-wrap: wrap; }
.row .grow { flex: 1 1 220px; min-width: 0; }
.fix { color: var(--muted); font-size: 14px; margin-top: 4px; }
.finding p { margin: 0; overflow-wrap: anywhere; }

.strip { display: flex; gap: 14px; overflow-x: auto; padding-bottom: 8px; align-items: flex-start; scroll-snap-type: x proximity; }
figure { margin: 0; flex: 0 0 auto; scroll-snap-align: start; }
figure img { display: block; border: 1px solid var(--line); border-radius: 8px; background: #fff; max-width: 100%; height: auto; }
figcaption { font-size: 13px; color: var(--muted); margin-top: 4px; max-width: 220px; }
.flag img { outline: 3px solid var(--problem); outline-offset: 2px; }
.flag figcaption { color: var(--problem); }

pre.cmd { background: var(--sunk); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin: 8px 0 0; overflow-x: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 var(--mono); }
.bar { height: 8px; background: var(--sunk); border-radius: 999px; overflow: hidden; margin: 10px 0 6px; }
.bar > span { display: block; height: 100%; background: var(--accent); border-radius: 999px; }

footer.foot { color: var(--muted); font-size: 13px; padding-block: 24px 40px; display: flex; gap: 12px; flex-wrap: wrap; justify-content: space-between; }

@media (max-width: 520px) {
  section.card { padding: 14px; border-radius: 12px; }
  .top .where { margin-inline-start: 0; width: 100%; }
}
@media (prefers-reduced-motion: no-preference) {
  .bar > span { transition: width 0.4s ease-out; }
}
`;

export interface PageOptions {
  title: string;
  /** Shown in the top bar, e.g. the project folder's name. */
  where?: string;
  /** Extra CSS for this kind of page. */
  css?: string;
  body: string;
  /** Reload the page this often, for a page that is rewritten while it is open. */
  refreshSeconds?: number;
}

export function page(o: PageOptions): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${o.refreshSeconds ? `<meta http-equiv="refresh" content="${o.refreshSeconds}">` : ''}
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(o.title)} · Doyen</title>
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(
    eyeMark(64)
      .replace(/var\(--ink\)/g, '#211e1c')
      .replace('var(--accent)', '#be351c'),
  )}">
<style>${THEME_CSS}${o.css ?? ''}</style></head><body>
<header class="top"><div class="wrap"><span class="brand">${eyeMark(30, 'Doyen')}<b>doyen</b></span>${o.where ? `<span class="where">${escapeHtml(o.where)}</span>` : ''}</div></header>
<main class="wrap">${o.body}</main>
<footer class="wrap foot"><span>Doyen · thoughtful engineering, measurable outcomes</span><span>Made in Egypt</span></footer>
</body></html>`;
}
