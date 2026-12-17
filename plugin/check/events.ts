import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * One local event log for every project and both agents: what the hooks saw and decided. The
 * console and the notes read it. Summaries only — never file contents, command output or values.
 */
export type EventType =
  | 'session'
  | 'ask'
  | 'deny'
  | 'allow'
  | 'approved'
  | 'gate-block'
  | 'gate-pass'
  | 'gate-skip'
  | 'check'
  | 'audit';

export interface DoyenEvent {
  t: number;
  type: EventType;
  agent: string;
  session: string;
  project: string;
  /** One short line a person can read. */
  text: string;
  /** Counts and small labels only. */
  data?: Record<string, string | number | boolean>;
}

const MAX_BYTES = 5 * 1024 * 1024;

export function eventsFile(env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  return path.join(base, 'doyen', 'events.jsonl');
}

const clean = (text: string, max: number) =>
  // eslint-disable-next-line no-control-regex
  text.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, max);

/** Never throws: a log that cannot be written must not disturb an agent's session. */
export function recordEvent(
  event: Omit<DoyenEvent, 't'>,
  env: NodeJS.ProcessEnv = process.env,
): void {
  try {
    const file = eventsFile(env);
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (existsSync(file) && statSync(file).size > MAX_BYTES) renameSync(file, `${file}.1`);
    const line: DoyenEvent = {
      ...event,
      t: Date.now(),
      text: clean(event.text, 240),
      project: clean(event.project, 300),
      session: clean(event.session, 64),
    };
    appendFileSync(file, `${JSON.stringify(line)}\n`, { mode: 0o600 });
  } catch {
    // Monitoring is a convenience; the hooks' decisions stand without it.
  }
}

/** The newest events, oldest first; malformed lines are skipped. */
export function readEvents(limit = 500, env: NodeJS.ProcessEnv = process.env): DoyenEvent[] {
  const file = eventsFile(env);
  if (!existsSync(file)) return [];
  const lines = readFileSync(file, 'utf8').trim().split('\n').slice(-limit);
  const out: DoyenEvent[] = [];
  for (const line of lines) {
    try {
      const e = JSON.parse(line) as DoyenEvent;
      if (typeof e.t === 'number' && typeof e.type === 'string') out.push(e);
    } catch {
      // Skip a half-written line.
    }
  }
  return out;
}
