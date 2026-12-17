import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readEvents, type DoyenEvent } from '../check/events.ts';
import { readJson, stateDir } from '../check/project.ts';
import { listApprovals, type Approval } from '../hooks/approvals.ts';
import { listPending, type Pending as PendingLesson } from '../check/lessons.ts';

/**
 * Everything the console shows, read from files Doyen already writes: the event log, each
 * project's state folder, and the benchmark's status file. Read-only, except approve/reject.
 */
export interface Session {
  key: string;
  agent: string;
  project: string;
  started: number;
  last: number;
  asks: number;
  denies: number;
  gate: 'blocked' | 'passed' | 'skipped' | '';
}

export interface PendingApproval extends Approval {
  project: string;
}

export interface ProjectChecks {
  project: string;
  check?: { at: number; code: number; text: string };
  audit?: { at: number; report: string };
}

export interface BenchStatus {
  runId: string;
  live: boolean;
  total: number;
  done: number;
  current: string;
  stage: string;
  spentUsd: number;
  capUsd: number;
  finished: boolean;
}

export interface Snapshot {
  events: DoyenEvent[];
  sessions: Session[];
  approvals: PendingApproval[];
  lessons: PendingLesson[];
  checks: ProjectChecks[];
  bench: BenchStatus | null;
}

const DAY = 24 * 60 * 60 * 1000;

export function sessionsOf(events: DoyenEvent[]): Session[] {
  const byKey = new Map<string, Session>();
  for (const e of events) {
    if (!e.session) continue;
    const key = `${e.agent}:${e.session}`;
    const s = byKey.get(key) ?? {
      key,
      agent: e.agent,
      project: e.project,
      started: e.t,
      last: e.t,
      asks: 0,
      denies: 0,
      gate: '' as const,
    };
    s.last = e.t;
    if (e.project) s.project = e.project;
    if (e.type === 'ask') s.asks++;
    if (e.type === 'deny') s.denies++;
    if (e.type === 'gate-block') s.gate = 'blocked';
    if (e.type === 'gate-pass') s.gate = 'passed';
    if (e.type === 'gate-skip') s.gate = 'skipped';
    byKey.set(key, s);
  }
  return [...byKey.values()].sort((a, b) => b.last - a.last);
}

/** Projects the hooks have seen, newest first; only folders that still exist. */
export function projectsOf(events: DoyenEvent[]): string[] {
  const seen: string[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const p = events[i]!.project;
    if (p && !seen.includes(p) && path.isAbsolute(p) && existsSync(p)) seen.push(p);
  }
  return seen;
}

export function pendingApprovals(projects: string[], env = process.env): PendingApproval[] {
  const out: PendingApproval[] = [];
  for (const project of projects) {
    try {
      for (const a of listApprovals(project, env)) {
        if (!a.used && !a.approved && Date.now() - a.created <= DAY) out.push({ ...a, project });
      }
    } catch {
      // A project without an approvals folder has nothing pending.
    }
  }
  return out.sort((a, b) => b.created - a.created);
}

export function projectChecks(project: string, env = process.env): ProjectChecks {
  const dir = stateDir(project, env);
  const result: ProjectChecks = { project };
  const checkFile = path.join(dir, 'last-check.json');
  const check = readJson<{ code: number; text: string }>(checkFile);
  if (check) result.check = { at: statSync(checkFile).mtimeMs, code: check.code, text: check.text };
  const audits = path.join(dir, 'audits');
  if (existsSync(audits)) {
    const latest = readdirSync(audits)
      .map((name) => path.join(audits, name, 'report.html'))
      .filter((file) => existsSync(file))
      .map((file) => ({ file, at: statSync(file).mtimeMs }))
      .sort((a, b) => b.at - a.at)[0];
    if (latest) result.audit = { at: latest.at, report: latest.file };
  }
  return result;
}

export function benchStatusFile(env = process.env): string {
  const runs = env.DOYEN_BENCH_RUNS ?? path.join(os.homedir(), '.cache', 'doyen-bench', 'runs');
  return path.join(runs, '..', 'status.json');
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export function benchStatus(env = process.env): BenchStatus | null {
  try {
    const s = JSON.parse(readFileSync(benchStatusFile(env), 'utf8'));
    if (typeof s.runId !== 'string' || typeof s.total !== 'number') return null;
    return {
      runId: s.runId,
      live: !s.finished && typeof s.pid === 'number' && alive(s.pid),
      total: s.total,
      done: Number(s.done) || 0,
      current: String(s.current ?? ''),
      stage: String(s.stage ?? ''),
      spentUsd: Number(s.spentUsd) || 0,
      capUsd: Number(s.capUsd) || 0,
      finished: !!s.finished,
    };
  } catch {
    return null;
  }
}

export function snapshot(env = process.env): Snapshot {
  const events = readEvents(2000, env);
  const projects = projectsOf(events);
  return {
    events,
    sessions: sessionsOf(events),
    approvals: pendingApprovals(projects, env),
    lessons: listPending(env),
    checks: projects.map((p) => projectChecks(p, env)).filter((c) => c.check || c.audit),
    bench: benchStatus(env),
  };
}

const ago = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
export { ago };

/** The same picture as plain text, for pipes, logs and terminals without raw mode. */
export function renderSnapshot(s: Snapshot): string {
  const lines = ['Doyen console', ''];
  lines.push(`Sessions (${s.sessions.length})`);
  for (const x of s.sessions.slice(0, 8)) {
    lines.push(
      `  ${x.agent.padEnd(6)} ${path.basename(x.project).padEnd(24)} ${ago(x.last).padEnd(8)} asks ${x.asks}, denies ${x.denies}${x.gate ? `, gate ${x.gate}` : ''}`,
    );
  }
  lines.push('', `Waiting for approval (${s.approvals.length})`);
  for (const a of s.approvals) {
    lines.push(`  ${a.id}  ${path.basename(a.project)}  [${a.cls}] ${a.summary}`);
  }
  if (s.approvals.length) lines.push('  Review with: doyen approvals, then doyen approve <id>');
  lines.push('', `Lessons waiting for you (${s.lessons.length})`);
  for (const l of s.lessons) lines.push(`  ${l.id}  ${l.project}  ${l.title}`);
  if (s.lessons.length) lines.push('  Read with: doyen lessons, then doyen lesson accept <id>');
  lines.push('', 'Checks');
  for (const c of s.checks.slice(0, 8)) {
    const check = c.check
      ? `check ${c.check.code === 0 ? 'clean' : 'problems'} ${ago(c.check.at)}`
      : '';
    const audit = c.audit ? `audit ${ago(c.audit.at)}` : '';
    lines.push(
      `  ${path.basename(c.project).padEnd(24)} ${[check, audit].filter(Boolean).join(' · ')}`,
    );
  }
  if (s.bench) {
    const b = s.bench;
    lines.push(
      '',
      `Benchmark ${b.runId}: ${b.done}/${b.total} ${b.live ? 'running' : b.finished ? 'finished' : 'stopped'}, $${b.spentUsd.toFixed(2)} of $${b.capUsd}`,
    );
    if (b.live) lines.push(`  ${b.current} — ${b.stage}`);
  }
  return lines.join('\n');
}
