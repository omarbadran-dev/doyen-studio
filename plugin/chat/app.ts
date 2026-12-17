import path from 'node:path';
import { createElement as h, useEffect, useRef, useState } from 'react';
import { Box, Text, render, useApp, useInput, useWindowSize } from 'ink';
import { numbered, reviewable } from '../hooks/approvals.ts';
import { ClaudeChat, type Act, type ChatEvent, type Status } from './claude.ts';

/** The terminal chat: Doyen's own screen for talking to Claude Code, on any computer. */

const TONE = { accent: '#e4583c', problem: 'red', note: 'yellow', ok: 'green', quiet: 'gray' };

export interface Entry {
  key: string;
  role: 'you' | 'claude' | 'thought' | 'action' | 'note' | 'problem';
  text: string;
  act?: Act;
  status?: Status;
}

export interface Totals {
  input: number;
  output: number;
  cost: number;
}

/** Folds one event into what the screen shows. Pure, so it can be tested without a terminal. */
export function fold(entries: Entry[], e: ChatEvent): Entry[] {
  switch (e.kind) {
    case 'text':
    case 'thought': {
      const key = `${e.kind}:${e.id}`;
      const at = entries.findIndex((x) => x.key === key);
      if (at < 0)
        return [...entries, { key, role: e.kind === 'text' ? 'claude' : 'thought', text: e.text }];
      return entries.map((x, i) => (i === at ? { ...x, text: x.text + e.text } : x));
    }
    case 'action': {
      const key = `action:${e.id}`;
      const entry: Entry = { key, role: 'action', text: '', act: e.act, status: e.status };
      return entries.some((x) => x.key === key)
        ? entries.map((x) => (x.key === key ? entry : x))
        : [...entries, entry];
    }
    case 'problem':
      return [...entries, { key: `problem:${entries.length}`, role: 'problem', text: e.text }];
    default:
      return entries;
  }
}

const MARK: Record<Status, string> = { running: '…', finished: '✓', broke: '✗', declined: '⊘' };

interface Line {
  text: string;
  color?: string;
  dim?: boolean;
  bold?: boolean;
}

/** Wraps text to the width of the screen. */
function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    let rest = raw;
    while (rest.length > width) {
      let cut = rest.lastIndexOf(' ', width);
      if (cut < width / 2) cut = width;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut).replace(/^ /, '');
    }
    out.push(rest);
  }
  return out;
}

/** What one entry looks like, line by line. */
export function linesOf(e: Entry, width: number): Line[] {
  switch (e.role) {
    case 'you':
      return wrap(e.text, width - 2).map((t, i) => ({ text: (i ? '  ' : '› ') + t, bold: true }));
    case 'claude':
      return wrap(e.text, width).map((t) => ({ text: t }));
    case 'thought': {
      const last = e.text.trim().split('\n').at(-1) ?? '';
      return [{ text: `  thinking: ${last}`.slice(0, width), dim: true }];
    }
    case 'action': {
      const act = e.act!;
      const color =
        e.status === 'broke'
          ? TONE.problem
          : e.status === 'finished'
            ? TONE.ok
            : e.status === 'declined'
              ? TONE.note
              : TONE.quiet;
      const lines: Line[] = [
        {
          text: `  ${MARK[e.status ?? 'running']} ${act.kind} ${act.title}`.slice(0, width),
          color,
        },
      ];
      if (e.status === 'broke') {
        for (const t of act.detail.split('\n').slice(0, 4))
          lines.push({ text: `      ${t}`.slice(0, width), dim: true });
      }
      return lines;
    }
    case 'problem':
      return wrap(e.text, width - 2).map((t) => ({ text: `! ${t}`, color: TONE.problem }));
    case 'note':
      return wrap(e.text, width).map((t) => ({ text: t, color: TONE.note }));
  }
}

/** The part of the conversation that fits, `back` lines up from the end. */
export function visible(entries: Entry[], width: number, rows: number, back: number): Line[] {
  const all: Line[] = [];
  for (const e of entries) {
    all.push(...linesOf(e, width));
    if (e.role === 'claude' || e.role === 'you') all.push({ text: '' });
  }
  const end = Math.max(rows, all.length - back);
  return all.slice(Math.max(0, end - rows), end);
}

interface Asking {
  id: string;
  act: Act;
  always: boolean;
}

const HELP =
  'Enter send · Esc stop the answer · /model <name> · /help · Ctrl+C quit · PgUp/PgDn scroll';

function App({ dir, model }: { dir: string; model?: string }) {
  const { exit } = useApp();
  const { columns, rows } = useWindowSize();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [state, setState] = useState<'starting' | 'ready' | 'working' | 'ended'>('starting');
  const [asking, setAsking] = useState<Asking | null>(null);
  const [totals, setTotals] = useState<Totals>({ input: 0, output: 0, cost: 0 });
  const [back, setBack] = useState(0);
  const [shown, setShown] = useState(model ?? '');
  const chat = useRef<ClaudeChat | null>(null);
  const counter = useRef(0);

  const note = (t: string, role: Entry['role'] = 'note') =>
    setEntries((all) => [...all, { key: `${role}:${counter.current++}`, role, text: t }]);

  useEffect(() => {
    let gone = false;
    const emit = (e: ChatEvent) => {
      if (e.kind === 'question') setAsking({ id: e.id, act: e.act, always: e.always });
      else if (e.kind === 'answer') setAsking((a) => (a && a.id === e.id ? null : a));
      else if (e.kind === 'tokens')
        setTotals((t) => ({
          input: t.input + e.input,
          output: t.output + e.output,
          cost: t.cost + e.cost,
        }));
      else if (e.kind === 'done') {
        setState('ready');
        setAsking(null);
      } else if (e.kind === 'ended') {
        setState('ended');
        setAsking(null);
      } else setEntries((all) => fold(all, e));
    };
    ClaudeChat.start({ dir, env: process.env, model, emit }).then(
      (c) => {
        if (gone) return c.close();
        chat.current = c;
        setState('ready');
      },
      (error: unknown) => {
        const why = error instanceof Error ? error.message : String(error);
        note(
          `${why}\nIs Claude Code installed? npm install -g @anthropic-ai/claude-code`,
          'problem',
        );
        setState('ended');
      },
    );
    return () => {
      gone = true;
      chat.current?.close();
    };
  }, []);

  const quit = () => {
    chat.current?.close();
    exit();
  };

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      if (state === 'working') void chat.current?.stop();
      else quit();
      return;
    }
    if (key.pageUp) return setBack((b) => b + Math.max(1, rows - 8));
    if (key.pageDown) return setBack((b) => Math.max(0, b - Math.max(1, rows - 8)));

    // A question comes first: nothing else is read until it is answered.
    if (asking) {
      const review = asking.act.detail || asking.act.title;
      const canApprove = reviewable(review);
      if (input === 'y' && canApprove) chat.current?.reply(asking.id, 'yes');
      else if (input === 'a' && canApprove && asking.always)
        chat.current?.reply(asking.id, 'always');
      else if (input === 'n' || key.escape) chat.current?.reply(asking.id, 'no');
      return;
    }

    if (key.escape) {
      if (state === 'working') void chat.current?.stop();
      return;
    }
    if (key.return) {
      const line = text.trim();
      if (!line) return;
      if (line === '/exit' || line === '/quit') return quit();
      if (line === '/help') {
        setText('');
        return note(HELP);
      }
      if (line.startsWith('/model')) {
        const name = line.slice(6).trim();
        setText('');
        if (!chat.current) return note('Claude Code is not running.', 'problem');
        chat.current.setModel(name).then(
          () => {
            setShown(name);
            note(name ? `Model: ${name}` : 'Model: Claude Code’s own choice');
          },
          (error: unknown) =>
            note(error instanceof Error ? error.message : String(error), 'problem'),
        );
        return;
      }
      if (state === 'starting') return note('Claude Code is still starting.');
      if (state === 'working') return note('Claude is still answering. Esc stops it.');
      if (state === 'ended' || !chat.current) return note('The conversation has ended.', 'problem');
      setText('');
      setBack(0);
      setEntries((all) => [...all, { key: `you:${counter.current++}`, role: 'you', text: line }]);
      setState('working');
      try {
        chat.current.send(line);
      } catch (error) {
        setState('ready');
        note(error instanceof Error ? error.message : String(error), 'problem');
      }
      return;
    }
    if (key.backspace || key.delete) return setText((t) => t.slice(0, -1));
    // Printable text, including a paste that arrives in one piece.
    if (input && !key.ctrl && !key.meta) setText((t) => t + input.replace(/[\r\n]+/g, ' '));
  });

  const width = Math.max(20, columns - 2);
  const review = asking ? asking.act.detail || asking.act.title : '';
  const canApprove = asking ? reviewable(review) : false;
  const askRows = asking ? Math.min(14, review.split('\n').length) + 3 : 0;
  const body = visible(entries, width, Math.max(3, rows - 5 - askRows), back);

  return h(
    Box,
    { flexDirection: 'column', paddingX: 1, height: rows },
    h(
      Box,
      { gap: 1 },
      h(Text, null, h(Text, { color: TONE.accent }, '●'), h(Text, { bold: true }, ' doyen')),
      h(Text, { color: TONE.quiet }, `claude${shown ? ` · ${shown}` : ''} · ${path.basename(dir)}`),
    ),
    h(
      Box,
      { flexDirection: 'column', flexGrow: 1 },
      ...body.map((l, i) =>
        h(Text, { key: i, color: l.color, dimColor: l.dim, bold: l.bold }, l.text || ' '),
      ),
      state === 'starting' ? h(Text, { color: TONE.quiet }, 'Starting Claude Code…') : null,
    ),
    asking
      ? h(
          Box,
          { flexDirection: 'column', borderStyle: 'round', borderColor: TONE.accent, paddingX: 1 },
          h(
            Text,
            { bold: true },
            `Claude wants to ${asking.act.kind === 'run' ? 'run exactly this' : `${asking.act.kind}: ${asking.act.title}`}`,
          ),
          canApprove
            ? h(Text, null, numbered(review.split('\n').slice(0, 14).join('\n')))
            : h(
                Text,
                { color: TONE.problem },
                'Too long to review on one screen; it cannot be approved.',
              ),
          h(
            Text,
            { color: TONE.quiet },
            `${canApprove ? 'y yes, once · ' : ''}${canApprove && asking.always ? 'a always · ' : ''}n no`,
          ),
        )
      : null,
    h(
      Box,
      null,
      h(Text, { color: TONE.accent }, '› '),
      h(Text, null, text),
      h(Text, { inverse: true }, ' '),
    ),
    h(
      Text,
      { color: TONE.quiet },
      `${state === 'working' ? 'working…' : state === 'ended' ? 'ended' : 'ready'} · ${totals.input} in / ${totals.output} out · $${totals.cost.toFixed(4)}${back ? ' · scrolled' : ''}`,
    ),
  );
}

export async function runChat(dir: string, model?: string): Promise<number> {
  // Ctrl+C is ours: it stops an answer that is being written, and quits when there is none.
  const app = render(h(App, { dir, model }), { exitOnCtrlC: false });
  await app.waitUntilExit();
  return 0;
}
