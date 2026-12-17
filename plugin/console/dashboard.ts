import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { numbered, visible } from '../hooks/approvals.ts';
import { escapeHtml as esc, page } from '../check/theme.ts';
import type { CraftStatus } from '../cli/craft.ts';
import { ago, type Snapshot } from './data.ts';

/**
 * The same picture as the console, as a page written to disk and opened in the browser. It has
 * no scripts and no server behind it: nothing on it can approve anything, and no web page can
 * reach it. Every word that came from an agent is escaped and its hidden characters shown.
 */
const WHAT: Record<string, string> = {
  D: 'adds a dependency',
  P: 'pushes, publishes or deploys',
  M: 'changes a database',
  S: 'touches a secret or an env file',
};

const EVENT: Record<string, [string, string]> = {
  deny: ['problem', 'stopped'],
  ask: ['note', 'asked you'],
  allow: ['plain', 'allowed'],
  approved: ['ok', 'approved'],
  'gate-block': ['problem', 'gate held'],
  'gate-pass': ['ok', 'gate passed'],
  'gate-skip': ['plain', 'gate skipped'],
  session: ['plain', 'session started'],
  check: ['plain', 'check'],
  audit: ['plain', 'audit'],
};

const fileLink = (file: string) => esc(pathToFileURL(file).href);
const tilde = (p: string) => {
  const home = os.homedir();
  return p === home || p.startsWith(home + path.sep) ? '~' + p.slice(home.length) : p;
};
const base = (p: string) => esc(path.basename(p) || p);
const said = (text: string) => esc(visible(text));
const time = (t: number) =>
  new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

function waiting(s: Snapshot): string {
  const items = [
    ...s.approvals.map(
      (
        a,
      ) => `<li><p class="title"><span class="badge accent">Approval</span> <b>${said(a.summary)}</b></p>
<p class="meta">${base(a.project)} · this ${WHAT[a.cls] ?? 'needs your approval'} · asked ${ago(a.created)}</p>
<details><summary class="meta">The exact action</summary><pre class="cmd">${said(numbered(a.detail ?? ''))}</pre></details>
<p class="fix">To allow it once, in your own terminal:</p><pre class="cmd">cd ${esc(tilde(a.project))}
doyen approve ${esc(a.id)}</pre></li>`,
    ),
    ...s.lessons.map(
      (
        l,
      ) => `<li><p class="title"><span class="badge note">Lesson</span> <b>${said(l.title)}</b></p><p class="meta">${esc(l.project)} · ${l.tags.map(esc).join(', ')}</p>
<p>${said(l.body)}</p>
<p class="fix">Keep it for later sessions, or discard it:</p><pre class="cmd">doyen lesson accept ${esc(l.id)}
doyen lesson reject ${esc(l.id)}</pre></li>`,
    ),
  ];
  return `<section class="card" id="waiting"><div class="card-head"><h2>Waiting for you</h2><span class="meta">${items.length ? `${items.length} item${items.length === 1 ? '' : 's'}` : ''}</span></div>
${items.length ? `<ul class="list">${items.join('')}</ul>` : '<p class="empty">Nothing is waiting. When an agent needs your yes, it appears here and in <code>doyen console</code>.</p>'}</section>`;
}

function sessions(s: Snapshot): string {
  const recent = s.sessions.slice(0, 8);
  const gate = (g: string) =>
    g === 'blocked'
      ? '<span class="badge problem">gate held</span>'
      : g === 'passed'
        ? '<span class="badge ok">gate passed</span>'
        : g === 'skipped'
          ? '<span class="badge plain">gate skipped</span>'
          : '';
  return `<section class="card"><div class="card-head"><h2>Sessions</h2><span class="meta">newest first</span></div>
${
  recent.length
    ? `<ul class="list">${recent
        .map(
          (x) => `<li><p class="title"><b>${base(x.project)}</b> ${gate(x.gate)}</p>
<p class="meta">${esc(x.agent)} · active ${ago(x.last)} · ${x.asks} asked · ${x.denies} stopped</p></li>`,
        )
        .join('')}</ul>`
    : '<p class="empty">No sessions yet. Start Claude Code or Codex with Doyen installed.</p>'
}</section>`;
}

function checks(s: Snapshot): string {
  return `<section class="card"><div class="card-head"><h2>Checks</h2><span class="meta">latest per project</span></div>
${
  s.checks.length
    ? `<ul class="list">${s.checks
        .map((c) => {
          const status = c.check
            ? c.check.code === 0
              ? '<span class="badge ok">check clean</span>'
              : '<span class="badge problem">check found problems</span>'
            : '';
          return `<li><p class="title"><b>${base(c.project)}</b> ${status}</p>
<p class="meta">${c.check ? `checked ${ago(c.check.at)}` : 'no check yet'}${c.audit ? ` · audited ${ago(c.audit.at)}` : ''}</p>
${c.check && c.check.code !== 0 ? `<details><summary class="meta">What the check said</summary><pre class="cmd">${said(c.check.text.split('\n').slice(0, 30).join('\n'))}</pre></details>` : ''}
${c.audit ? `<p class="fix"><a href="${fileLink(c.audit.report)}">Open the latest audit report</a></p>` : ''}</li>`;
        })
        .join('')}</ul>`
    : '<p class="empty">No checks recorded yet. They appear after an agent runs <code>doyen-check</code> or <code>doyen audit</code>.</p>'
}</section>`;
}

function activity(s: Snapshot): string {
  const events = s.events.slice(-15).reverse();
  return `<section class="card"><div class="card-head"><h2>Recent activity</h2></div>
${
  events.length
    ? `<ul class="list">${events
        .map((e) => {
          const [tone, word] = EVENT[e.type] ?? ['plain', e.type];
          return `<li><p class="title"><span class="badge ${tone}">${esc(word)}</span> ${said(e.text)}</p>
<p class="meta">${esc(e.agent)} · ${base(e.project)} · ${ago(e.t)}</p></li>`;
        })
        .join('')}</ul>`
    : '<p class="empty">Nothing has happened yet.</p>'
}</section>`;
}

function craft(list: CraftStatus[]): string {
  return `<section class="card"><div class="card-head"><h2>Optional apps</h2><span class="meta">Doyen works without them</span></div>
<ul class="list">${list
    .map((c) => {
      const agents = [c.claude && 'Claude Code', c.codex && 'Codex'].filter(Boolean).join(' and ');
      const badge = !c.installed
        ? '<span class="badge plain">not installed</span>'
        : agents
          ? `<span class="badge ok">connected</span>`
          : '<span class="badge note">installed, not connected</span>';
      return `<li><p class="title"><b>${c.app === 'figcraft' ? 'FigCraft' : 'EffectCraft'}</b> ${badge}</p>
<p class="meta">${c.app === 'figcraft' ? 'Design screens before code' : 'Motion: Lottie, WebM, MP4'}${c.installed ? ` · ${esc(c.installed)}` : ''}${agents ? ` · ${agents}` : ''}</p>
${!c.installed || !agents ? `<pre class="cmd">doyen craft install ${c.app}</pre>` : ''}</li>`;
    })
    .join('')}</ul></section>`;
}

function bench(s: Snapshot): string {
  const b = s.bench;
  if (!b) return '';
  const pct = b.total ? Math.round((b.done / b.total) * 100) : 0;
  const state = b.live
    ? '<span class="badge accent">running</span>'
    : b.finished
      ? '<span class="badge ok">finished</span>'
      : '<span class="badge plain">stopped</span>';
  return `<section class="card"><div class="card-head"><h2>Benchmark</h2>${state}<span class="meta">${esc(b.runId)}</span></div>
<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${b.total}" aria-valuenow="${b.done}" aria-label="Runs done"><span style="width:${pct}%"></span></div>
<p class="meta">${b.done} of ${b.total} runs · $${b.spentUsd.toFixed(2)} of a $${b.capUsd} cap${b.live ? ` · now ${esc(b.current)}, ${esc(b.stage)}` : ''}</p></section>`;
}

export function renderDashboard(
  s: Snapshot,
  craftList: CraftStatus[],
  now = Date.now(),
  refreshSeconds?: number,
): string {
  const waitingCount = s.approvals.length + s.lessons.length;
  const day = s.sessions.filter((x) => now - x.last < 24 * 3600 * 1000).length;
  const failing = s.checks.filter((c) => c.check && c.check.code !== 0).length;
  const stat = (n: number | string, label: string, tone = '') =>
    `<div class="stat ${tone}"><span class="n">${n}</span><span class="l">${label}</span></div>`;
  const body = `<div class="hero"><p class="eyebrow">Updated ${esc(time(now))}${refreshSeconds ? ' · refreshes by itself' : ''}</p>
<h1>${waitingCount ? `${waitingCount} thing${waitingCount === 1 ? '' : 's'} need${waitingCount === 1 ? 's' : ''} you` : 'All quiet'}</h1>
<p class="lede">What your coding agents did, what they are waiting for, and what the checks found. Approving happens in your own terminal, never on this page.</p></div>
<div class="summary">${stat(waitingCount, 'waiting for you', waitingCount ? 'problem' : 'ok')}${stat(day, 'sessions today')}${stat(failing, 'projects with problems', failing ? 'problem' : 'ok')}${stat(s.checks.length, 'projects checked')}</div>
${waiting(s)}<div class="grid">${sessions(s)}${checks(s)}${activity(s)}<div>${craft(craftList)}${bench(s)}</div></div>`;
  return page({
    title: waitingCount ? `(${waitingCount}) Dashboard` : 'Dashboard',
    where: os.hostname(),
    body,
    refreshSeconds,
    css: `.grid { display: grid; gap: 16px; margin: 16px 0; } .grid section.card { margin: 0 0 16px; }
@media (min-width: 960px) { .grid { grid-template-columns: 1fr 1fr; align-items: start; } .grid section.card { margin: 0; } .grid > div > section.card + section.card { margin-top: 16px; } }
.list p { margin: 0; } .title { margin: 0 0 2px; overflow-wrap: anywhere; } .title .badge { margin-inline-end: 4px; vertical-align: 1px; }
.list > li > p + p { margin-top: 2px; } details summary { cursor: pointer; margin-top: 6px; } details[open] summary { margin-bottom: 4px; }`,
  });
}

export function dashboardFile(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(base, 'doyen', 'dashboard.html');
}

export function writeDashboard(html: string, env: NodeJS.ProcessEnv = process.env): string {
  const file = dashboardFile(env);
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, html, { mode: 0o600 });
  return file;
}
