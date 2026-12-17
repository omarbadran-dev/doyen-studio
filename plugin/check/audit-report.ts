import { writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AuditResult } from './audit.ts';
import type { Finding } from './report.ts';
import { escapeHtml, page } from './theme.ts';

const MAX_LINES = 60;
const MAX_CHARS = 6000;

const all = (result: AuditResult): Finding[] => [
  ...result.findings,
  ...result.pages.flatMap((page) => page.findings),
];

export function auditCounts(result: AuditResult) {
  const findings = all(result);
  return {
    problems: findings.filter((f) => !f.advisory).length,
    notes: findings.filter((f) => f.advisory).length,
  };
}

export function auditExitCode(result: AuditResult): 0 | 1 | 2 {
  if (auditCounts(result).problems) return 1;
  return result.pages.length ? 0 : 2;
}

/** Problems before notes, worst first. */
const sorted = (findings: Finding[]) =>
  [...findings].sort(
    (a, b) => Number(a.advisory ?? false) - Number(b.advisory ?? false) || b.weight - a.weight,
  );

/** What the agent reads: verdict first, worst first, short. */
export function renderAuditText(result: AuditResult, reportFile: string | null): string {
  const { problems, notes } = auditCounts(result);
  const head = [
    problems ? `${problems} problem${problems > 1 ? 's' : ''}` : 'no problems found',
    `${notes} note${notes === 1 ? '' : 's'}`,
    `${result.pages.length} page${result.pages.length === 1 ? '' : 's'} × ${result.viewports.join('/')}px`,
    `${result.seconds} s`,
  ].join(' · ');
  const lines = [`doyen audit: ${head}`];
  const ordered = sorted(all(result));
  for (const f of ordered) {
    lines.push(`${(f.advisory ? 'NOTE' : f.area).padEnd(7)} ${f.text}`, `        fix: ${f.fix}`);
  }
  if (reportFile) lines.push(`report with screenshots: ${reportFile}`);
  lines.push(`not measured: ${result.notMeasured.join('; ')}`);
  let text = lines.slice(0, MAX_LINES).join('\n');
  if (lines.length > MAX_LINES) text += `\n… ${lines.length - MAX_LINES} more lines in the report`;
  return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS)}\n… cut` : text;
}

const escape = (value: unknown) => escapeHtml(String(value));

const AREA: Record<Finding['area'], string> = {
  SECRET: 'secret',
  PHONE: 'phone',
  A11Y: 'accessibility',
  PAGE: 'page',
  BUILD: 'build',
  ARABIC: 'Arabic',
  DESIGN: 'design',
  CSS: 'CSS',
};

// Inside a page's own card its path is already the heading.
const withoutPath = (text: string, pagePath?: string) =>
  pagePath && text.startsWith(`${pagePath}: `)
    ? text.slice(pagePath.length + 2)
    : pagePath && text.startsWith(`${pagePath} `)
      ? text.slice(pagePath.length + 1)
      : text;

const findingList = (findings: Finding[], pagePath?: string) =>
  findings.length
    ? `<ul class="list">${sorted(findings)
        .map(
          (f) =>
            `<li class="finding"><p class="title">${f.advisory ? '<span class="badge note">Note</span>' : `<span class="badge problem">Problem · ${escape(AREA[f.area] ?? f.area)}</span>`} ${escape(withoutPath(f.text, pagePath))}</p><p class="fix">${escape(f.fix)}</p></li>`,
        )
        .join('')}</ul>`
    : '<p class="empty">Nothing found on this page.</p>';

const REPORT_CSS = `
.list p { margin: 0; } .title { margin: 0 0 2px; overflow-wrap: anywhere; } .title .badge { margin-inline-end: 4px; vertical-align: 1px; }
.shots figure img { width: auto; max-height: 520px; }
.frames figure img { width: 180px; }
table.controls { border-collapse: collapse; }
table.controls th { text-align: start; font-weight: 600; padding: 10px 12px 10px 0; border-top: 1px solid var(--line); vertical-align: top; min-width: 120px; max-width: 180px; overflow-wrap: anywhere; }
table.controls th small { display: block; font-weight: 400; color: var(--muted); }
table.controls td { padding: 10px 10px 10px 0; border-top: 1px solid var(--line); vertical-align: top; font-size: 12px; color: var(--muted); }
table.controls img { display: block; max-width: 200px; height: auto; border: 1px solid var(--line); border-radius: 6px; background: #fff; margin-bottom: 4px; }
table.controls td.same span { color: var(--note); }
.legend { display: flex; gap: 8px 16px; flex-wrap: wrap; margin: 12px 0 0; color: var(--muted); font-size: 14px; }
`;

/** What the person reads. Every string from the page is escaped: it is data, not markup. */
export function writeAuditHtml(result: AuditResult, outDir: string): string {
  const rel = (file: string) => escape(path.relative(outDir, file).split(path.sep).join('/'));
  const { problems, notes } = auditCounts(result);
  const sections = result.pages
    .map((page) => {
      const pageProblems = page.findings.filter((f) => !f.advisory).length;
      const shots = page.shots
        .map(
          (s) =>
            `<figure><img src="${rel(s.file)}" alt="${escape(page.path)} at ${s.width}px" loading="lazy" style="width:${Math.min(s.width, 360)}px"><figcaption>${s.width}px, first screen</figcaption></figure>`,
        )
        .join('');
      const frames = page.frames
        .map(
          (fr) =>
            `<figure class="${fr.issues.length ? 'flag' : ''}"><img src="${rel(fr.file)}" alt="scrolled to ${fr.y}px" loading="lazy"><figcaption>${fr.y}px${fr.issues.length ? `<br>${fr.issues.map(escape).join('<br>')}` : ''}</figcaption></figure>`,
        )
        .join('');
      const controls = page.controls
        .map(
          (c) =>
            `<tr><th scope="row">${escape(c.name)}<small>${escape(c.kind)}</small></th>${c.states
              .map(
                (st) =>
                  `<td class="${c.unchanged.includes(st.state) ? 'same' : ''}"><img src="${rel(st.file)}" alt="${escape(c.name)}, ${st.state}" loading="lazy"><span>${st.state}${c.unchanged.includes(st.state) ? ' · same as default' : ''}</span></td>`,
              )
              .join('')}</tr>`,
        )
        .join('');
      const weight = page.weight
        ? `${page.weight.totalKb} KB at load · JavaScript ${page.weight.jsKb} KB${page.weight.mediaKb ? ` · video ${page.weight.mediaKb} KB` : ''}${page.weight.largestImage ? ` · largest image ${escape(page.weight.largestImage.name)} (${page.weight.largestImage.kb} KB)` : ''}`
        : '';
      return `<section class="card"><div class="card-head"><h2>${escape(page.path)}</h2>${pageProblems ? `<span class="badge problem">${pageProblems} problem${pageProblems === 1 ? '' : 's'}</span>` : '<span class="badge ok">no problems</span>'}<span class="meta">${weight}</span></div>
${findingList(page.findings, page.path)}
<h3>Each screen size</h3><div class="strip shots">${shots}</div>
${frames ? `<h3>Scrolling on a phone, screen by screen</h3><div class="strip frames">${frames}</div>` : ''}
${controls ? `<h3>Controls, state by state</h3><p class="meta">One of each kind of control on this page, as a phone shows it. Each should be clear at rest and visibly different when focused and pressed.</p><div class="strip"><table class="controls">${controls}</table></div>` : ''}</section>`;
    })
    .join('\n');
  const stat = (n: number | string, label: string, tone = '') =>
    `<div class="stat ${tone}"><span class="n">${n}</span><span class="l">${label}</span></div>`;
  const body = `<div class="hero"><p class="eyebrow">Design audit · ${escape(new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }))}</p>
<h1>${problems ? `${problems} problem${problems === 1 ? '' : 's'} to fix` : 'No problems found'}</h1>
<p class="lede">${result.pages.length} page${result.pages.length === 1 ? '' : 's'} at ${result.viewports.join(', ')} px, scrolled on a phone, with motion reduced and scripts off. Site: ${escape(result.siteDir ?? 'not served')}.</p></div>
<div class="summary">${stat(problems, 'problems', problems ? 'problem' : 'ok')}${stat(notes, 'notes for you', notes ? 'note' : '')}${stat(result.pages.length, 'pages')}${stat(`${result.seconds}s`, 'to run')}</div>
<p class="legend"><span><span class="badge problem">Problem</span> a defect a program can prove</span><span><span class="badge note">Note</span> a judgment call for you</span></p>
${result.findings.length ? `<section class="card"><div class="card-head"><h2>Whole site</h2></div>${findingList(result.findings)}</section>` : ''}
${sections}
<section class="card"><div class="card-head"><h2>Not measured</h2></div><p class="meta">${escape(result.notMeasured.join('; ') || 'nothing left out')}</p></section>`;
  const html = page({
    title: `Audit of ${path.basename(result.root)}`,
    where: path.basename(result.root),
    css: REPORT_CSS,
    body,
  });
  const file = path.join(outDir, 'report.html');
  writeFileSync(file, html, { mode: 0o600 });
  return file;
}
