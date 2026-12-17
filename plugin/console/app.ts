import path from 'node:path';
import { openFile } from '../check/platform.ts';
import { createElement as h, useEffect, useState, type ReactNode } from 'react';
import { Box, Text, render, useApp, useInput, useWindowSize } from 'ink';
import { grantApproval, numbered, rejectApproval, reviewable } from '../hooks/approvals.ts';
import { ago, snapshot, type Snapshot } from './data.ts';
import { renderDashboard, writeDashboard } from './dashboard.ts';
import { craftStatus } from '../cli/craft.ts';
import { acceptLesson, rejectLesson } from '../check/lessons.ts';
import { PRESENCE_HINT, underAgent } from '../hooks/presence.ts';

/** The live console: what agents are doing, what waits for the person, and what the checks say. */
const TABS = ['Live', 'Approvals', 'Lessons', 'Checks', 'Benchmark'] as const;
type Tab = (typeof TABS)[number];
type Pending = { kind: 'approve' | 'reject' | 'keep' | 'discard'; id: string } | null;

// The pages' tones, in a terminal: vermilion means "needs you", red a problem, amber an ask.
const TONE = { accent: '#e4583c', problem: 'red', note: 'yellow', ok: 'green', quiet: 'gray' };

const EVENT_COLOR: Record<string, string> = {
  deny: TONE.problem,
  ask: TONE.note,
  'gate-block': TONE.problem,
  'gate-pass': TONE.ok,
  approved: TONE.ok,
  allow: TONE.quiet,
  session: TONE.quiet,
};

const line = (key: string | number, ...children: ReactNode[]) =>
  h(Text, { key, wrap: 'truncate-end' }, ...children);
const dim = (text: string) => h(Text, { color: 'gray' }, text);

function Live({ s, rows }: { s: Snapshot; rows: number }) {
  const sessions = s.sessions.slice(0, 5);
  const events = s.events.slice(-Math.max(3, rows - sessions.length - 6)).reverse();
  return h(
    Box,
    { flexDirection: 'column' },
    h(Text, { bold: true }, 'Sessions'),
    sessions.length ? null : dim('  none yet: start Claude Code or Codex with Doyen installed'),
    ...sessions.map((x) =>
      line(
        x.key,
        `  ${x.agent.padEnd(6)} ${path.basename(x.project).padEnd(22)} ${ago(x.last).padEnd(8)} `,
        h(Text, { color: x.denies ? 'red' : undefined }, `denies ${x.denies}`),
        `, asks ${x.asks}`,
        x.gate
          ? h(Text, { color: x.gate === 'blocked' ? 'red' : 'green' }, `, gate ${x.gate}`)
          : '',
      ),
    ),
    h(Text, { bold: true }, '\nRecent'),
    ...events.map((e, i) =>
      line(
        i,
        dim(`  ${new Date(e.t).toTimeString().slice(0, 8)} `),
        h(Text, { color: EVENT_COLOR[e.type] }, e.type.padEnd(10)),
        ` ${e.agent.padEnd(6)} ${e.text}`,
      ),
    ),
  );
}

function Approvals({ s, index, pending }: { s: Snapshot; index: number; pending: Pending }) {
  if (!s.approvals.length) return dim('Nothing is waiting for you.');
  const a = s.approvals[Math.min(index, s.approvals.length - 1)]!;
  return h(
    Box,
    { flexDirection: 'column' },
    ...s.approvals.map((x) =>
      line(
        x.id,
        h(Text, { inverse: x.id === a.id }, ` ${x.id} `),
        ` ${path.basename(x.project).padEnd(20)} [${x.cls}] ${x.summary}`,
      ),
    ),
    h(Text, { bold: true }, `\nThe agent wants to run exactly this (in ${a.project}):`),
    reviewable(a.detail ?? '')
      ? h(Text, null, numbered(a.detail))
      : h(Text, { color: 'red' }, 'Too long to review on one screen; it cannot be approved.'),
    pending
      ? h(
          Text,
          { color: pending.kind === 'approve' ? 'green' : 'red', bold: true },
          `\n${pending.kind === 'approve' ? 'Approve this exact action, once' : 'Reject this request'}? y / n`,
        )
      : dim('\na approve · r reject · ↑↓ choose'),
  );
}

function Lessons({ s, index, pending }: { s: Snapshot; index: number; pending: Pending }) {
  if (!s.lessons.length)
    return dim('No lessons are waiting. Agents propose one when a task taught something.');
  const l = s.lessons[Math.min(index, s.lessons.length - 1)]!;
  return h(
    Box,
    { flexDirection: 'column' },
    ...s.lessons.map((x) =>
      line(
        x.id,
        h(Text, { inverse: x.id === l.id }, ` ${x.id} `),
        ` ${x.project.padEnd(20)} ${x.title}`,
      ),
    ),
    h(Text, { bold: true }, `\n${l.title}`),
    h(Text, null, l.body),
    dim(`tags: ${l.tags.join(', ')}`),
    pending
      ? h(
          Text,
          { color: pending.kind === 'keep' ? 'green' : 'red', bold: true },
          `\n${pending.kind === 'keep' ? 'Keep this lesson? Later sessions on matching projects will be shown it' : 'Discard this lesson'}? y / n`,
        )
      : dim('\na keep · r discard · ↑↓ choose'),
  );
}

function Checks({ s, index }: { s: Snapshot; index: number }) {
  if (!s.checks.length) return dim('No checks or audits recorded yet.');
  const c = s.checks[Math.min(index, s.checks.length - 1)]!;
  return h(
    Box,
    { flexDirection: 'column' },
    ...s.checks.map((x) =>
      line(
        x.project,
        h(Text, { inverse: x.project === c.project }, ` ${path.basename(x.project).padEnd(22)} `),
        x.check
          ? h(
              Text,
              { color: x.check.code === 0 ? 'green' : 'red' },
              ` check ${x.check.code === 0 ? 'clean' : 'problems'} ${ago(x.check.at)}`,
            )
          : '',
        x.audit ? ` · audit ${ago(x.audit.at)}` : '',
      ),
    ),
    c.check ? h(Text, null, `\n${c.check.text.split('\n').slice(0, 14).join('\n')}`) : null,
    dim(c.audit ? '\no open the latest audit report · ↑↓ choose' : '\n↑↓ choose'),
  );
}

function Benchmark({ s }: { s: Snapshot }) {
  const b = s.bench;
  if (!b) return dim('No benchmark run on this machine.');
  const width = 30;
  const filled = b.total ? Math.round((b.done / b.total) * width) : 0;
  return h(
    Box,
    { flexDirection: 'column' },
    h(Text, null, `Run ${b.runId} — ${b.live ? 'running' : b.finished ? 'finished' : 'stopped'}`),
    h(
      Text,
      null,
      h(Text, { color: TONE.accent }, '█'.repeat(filled)),
      dim('░'.repeat(width - filled)),
      ` ${b.done}/${b.total}`,
    ),
    h(Text, null, `Spent $${b.spentUsd.toFixed(2)} of a $${b.capUsd} cap`),
    b.live ? h(Text, null, `Now: ${b.current} — ${b.stage}`) : null,
  );
}

function App() {
  const { exit } = useApp();
  const { rows } = useWindowSize();
  const [s, setS] = useState<Snapshot>(() => snapshot());
  const [tab, setTab] = useState<Tab>('Live');
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState<Pending>(null);
  const [message, setMessage] = useState('');
  // Checked once, when it first matters: the console's process tree does not change while it runs,
  // and reading it takes a few seconds on Windows, which opening the console should not cost.
  const [agentAbove] = useState(() => {
    let reason: string | null | undefined;
    return () => (reason === undefined ? (reason = underAgent()) : reason);
  });

  useEffect(() => {
    const timer = setInterval(() => setS(snapshot()), 2000);
    return () => clearInterval(timer);
  }, []);

  useInput((input, key) => {
    if (pending) {
      const lesson = s.lessons.find((x) => x.id === pending.id);
      if (input === 'y' && lesson && (pending.kind === 'keep' || pending.kind === 'discard')) {
        if (pending.kind === 'keep') {
          const file = agentAbove() ? null : acceptLesson(lesson.id);
          setMessage(file ? `Kept: ${file}` : `${lesson.id} could not be kept.`);
        } else {
          rejectLesson(lesson.id);
          setMessage(`Discarded ${lesson.id}.`);
        }
        setS(snapshot());
        setPending(null);
        return;
      }
      const a = s.approvals.find((x) => x.id === pending.id);
      if (input === 'y' && a && (pending.kind === 'approve' || pending.kind === 'reject')) {
        const done =
          pending.kind === 'approve'
            ? !agentAbove() && reviewable(a.detail ?? '') && grantApproval(a.project, a.id)
            : rejectApproval(a.project, a.id);
        setMessage(
          done
            ? pending.kind === 'approve'
              ? `Approved ${a.id}: the agent can run exactly that once, within 24 hours.`
              : `Rejected ${a.id}.`
            : `${a.id} could not be changed (already used or gone).`,
        );
        setS(snapshot());
      }
      setPending(null);
      return;
    }
    if (input === 'q' || key.escape) exit();
    if (input === 'd') {
      // The same picture as a page in the browser; nothing on it can approve.
      const file = writeDashboard(renderDashboard(snapshot(), craftStatus()));
      openFile(file);
      setMessage(`Opened the dashboard: ${file}`);
    }
    const n = Number(input);
    if (n >= 1 && n <= TABS.length) {
      setTab(TABS[n - 1]!);
      setIndex(0);
    }
    if (key.rightArrow || key.tab) setTab(TABS[(TABS.indexOf(tab) + 1) % TABS.length]!);
    if (key.leftArrow) setTab(TABS[(TABS.indexOf(tab) + TABS.length - 1) % TABS.length]!);
    if (key.upArrow) setIndex((i) => Math.max(0, i - 1));
    if (key.downArrow) setIndex((i) => i + 1);
    const lesson = s.lessons[Math.min(index, s.lessons.length - 1)];
    if (tab === 'Lessons' && lesson && input === 'a' && agentAbove()) {
      setMessage(`Not keeping it, because ${agentAbove()}. ${PRESENCE_HINT}`);
    } else if (tab === 'Lessons' && lesson && (input === 'a' || input === 'r')) {
      setMessage('');
      setPending({ kind: input === 'a' ? 'keep' : 'discard', id: lesson.id });
    }
    const selected = s.approvals[Math.min(index, s.approvals.length - 1)];
    if (tab === 'Approvals' && selected && input === 'a' && agentAbove()) {
      setMessage(`Not approving, because ${agentAbove()}. ${PRESENCE_HINT}`);
    } else if (tab === 'Approvals' && selected && (input === 'a' || input === 'r')) {
      setMessage('');
      setPending({ kind: input === 'a' ? 'approve' : 'reject', id: selected.id });
    }
    const report = s.checks[Math.min(index, s.checks.length - 1)]?.audit?.report;
    if (tab === 'Checks' && input === 'o' && report) {
      openFile(report);
      setMessage(`Opened ${report}`);
    }
  });

  const body =
    tab === 'Live'
      ? h(Live, { s, rows })
      : tab === 'Approvals'
        ? h(Approvals, { s, index, pending })
        : tab === 'Lessons'
          ? h(Lessons, { s, index, pending })
          : tab === 'Checks'
            ? h(Checks, { s, index })
            : h(Benchmark, { s });

  return h(
    Box,
    { flexDirection: 'column', paddingX: 1 },
    h(
      Box,
      { gap: 1, marginBottom: 1 },
      h(Text, null, h(Text, { color: TONE.accent }, '●'), h(Text, { bold: true }, ' doyen')),
      ...TABS.map((t, i) => {
        const waiting =
          t === 'Approvals' ? s.approvals.length : t === 'Lessons' ? s.lessons.length : 0;
        return h(
          Text,
          { key: t, inverse: t === tab },
          ` ${i + 1} ${t}`,
          waiting ? h(Text, { color: TONE.accent, bold: true }, ` ${waiting}`) : '',
          ' ',
        );
      }),
    ),
    body,
    message ? h(Text, { color: TONE.note }, `\n${message}`) : null,
    dim('\n1–5 or ←→ tabs · d open in the browser · q quit'),
  );
}

export async function runConsole(): Promise<number> {
  const app = render(h(App));
  await app.waitUntilExit();
  return 0;
}
