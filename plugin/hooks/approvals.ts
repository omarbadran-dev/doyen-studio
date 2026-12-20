import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { readJson, sha, stateDir, writeJson } from '../check/project.ts';

/**
 * Single-use approvals for agents whose hooks cannot ask (Codex). The guard denies the action and
 * files a request; the person approves it in their own terminal with `doyen approve <id>`; the
 * next identical call goes through once. Stored outside the project, so a repository cannot plant one.
 */
export interface Approval {
  id: string;
  cls: string;
  summary: string;
  /** The whole action as it will run: what the person is shown and approves. */
  detail: string;
  action: string;
  created: number;
  approved?: number;
  used?: number;
  /** Closed by the person without approving. */
  rejected?: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
/** Longer than this cannot be reviewed on a screen, so it is not offered for approval at all. */
export const MAX_DETAIL = 4000;

/**
 * Text shown to the person exactly as it is: control characters and bidi overrides (which can
 * hide or reorder text in a terminal) are written out as escapes instead of being interpreted.
 */
export function visible(text: string): string {
  return text.replace(
    // Matching control characters is the point here.
    // eslint-disable-next-line no-control-regex
    /[\x00-\x09\x0b-\x1f\x7f-\x9f\u00ad\u061c\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

const MAX_LINES = 60;

/**
 * Whether a person can read the whole action on one screen: short enough, few enough lines, and no
 * long run of blank space that would push the rest out of view.
 */
export function reviewable(detail: string): boolean {
  return (
    detail.length > 0 &&
    detail.length <= MAX_DETAIL &&
    detail.split('\n').length <= MAX_LINES &&
    !/[ \t]{40,}|\n\s*\n\s*\n/.test(detail)
  );
}

/** Each line numbered, so nothing can hide between lines. */
export function numbered(detail: string): string {
  return visible(detail)
    .split('\n')
    .map((line, i) => `${String(i + 1).padStart(3)} │ ${line}`)
    .join('\n');
}

export function actionDetail(tool: string, toolInput: Record<string, unknown>): string {
  if (tool === 'Bash') return String(toolInput.command ?? '');
  if (tool === 'Patch') return String(toolInput.patch ?? '');
  return JSON.stringify(toolInput, null, 2);
}
const dirOf = (root: string, env: NodeJS.ProcessEnv) => {
  const dir = path.join(stateDir(root, env), 'approvals');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
};

export function actionHash(tool: string, toolInput: Record<string, unknown>): string {
  const what = tool === 'Bash' ? String(toolInput.command ?? '').trim() : canonical(toolInput);
  return sha(`${tool}\0${what}`);
}

/**
 * JSON with keys sorted at every depth. (An array given to JSON.stringify as a replacer is an
 * allow-list applied at every level, so it dropped every nested key and one approval matched
 * other actions of the same shape.)
 */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function requestApproval(
  root: string,
  action: string,
  cls: string,
  summary: string,
  detail: string,
  env: NodeJS.ProcessEnv = process.env,
): Approval {
  // An open request for the same action is reused; a used one stays in the history.
  const open = listApprovals(root, env).find((a) => a.action === action && !a.used);
  if (open) return open;
  let id = randomBytes(3).toString('hex');
  while (existsSync(path.join(dirOf(root, env), `${id}.json`))) id = randomBytes(3).toString('hex');
  const approval: Approval = {
    id,
    cls,
    summary: visible(summary).slice(0, 160),
    detail,
    action,
    created: Date.now(),
  };
  writeJson(path.join(dirOf(root, env), `${id}.json`), approval);
  return approval;
}

/** True once for an approved, unused, fresh approval of exactly this action. */
export function consumeApproval(
  root: string,
  action: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const approval = listApprovals(root, env).find(
    (a) => a.action === action && a.approved && !a.used && Date.now() - a.approved <= DAY,
  );
  if (!approval) return false;
  writeJson(path.join(dirOf(root, env), `${approval.id}.json`), { ...approval, used: Date.now() });
  return true;
}

export function listApprovals(root: string, env: NodeJS.ProcessEnv = process.env): Approval[] {
  const dir = dirOf(root, env);
  return readdirSync(dir)
    .filter((name) => /^[0-9a-f]{6}\.json$/.test(name))
    .map((name) => readJson<Approval>(path.join(dir, name)))
    .filter((a): a is Approval => !!a)
    .sort((a, b) => b.created - a.created);
}

export function grantApproval(
  root: string,
  id: string,
  env: NodeJS.ProcessEnv = process.env,
): Approval | null {
  if (!/^[0-9a-f]{6}$/.test(id)) return null;
  const file = path.join(dirOf(root, env), `${id}.json`);
  if (!existsSync(file)) return null;
  const approval = readJson<Approval>(file);
  if (!approval || approval.used) return null;
  const granted = { ...approval, approved: Date.now() };
  writeJson(file, granted);
  return granted;
}

/** The person said no: the request is closed and the action stays denied. */
export function rejectApproval(
  root: string,
  id: string,
  env: NodeJS.ProcessEnv = process.env,
): Approval | null {
  if (!/^[0-9a-f]{6}$/.test(id)) return null;
  const file = path.join(dirOf(root, env), `${id}.json`);
  const approval = readJson<Approval>(file);
  if (!approval || approval.used) return null;
  const closed = { ...approval, used: Date.now(), rejected: true };
  writeJson(file, closed);
  return closed;
}
