import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runSync } from './platform.ts';
import { allScripts, readJson, sha, stateDir, writeJson } from './project.ts';

/**
 * Releases (spec §12) and decision records (spec §9). Staging runs the project's own deploy
 * command after a clean check, only with the person's consent to exactly that command. Production
 * always needs the person at the terminal. Nothing here invents a URL: one is reported only if
 * the deploy printed it.
 */
export type Target = 'staging' | 'production' | 'rollback';

const TOKEN = /^[\w@./:=+,-]{1,100}$/;

export function releaseCommand(root: string, target: Target): string[] | null {
  const raw = readJson<{ release?: Record<string, unknown> }>(
    path.join(root, '.doyen', 'project.json'),
  );
  const argv = raw?.release?.[target];
  if (!Array.isArray(argv) || !argv.length || argv.length > 12) return null;
  return argv.every((t) => typeof t === 'string' && TOKEN.test(t)) ? (argv as string[]) : null;
}

const consentFile = (root: string, env: NodeJS.ProcessEnv) =>
  path.join(stateDir(root, env), 'release-consent.json');

/**
 * A deploy command such as `pnpm deploy:staging` runs a package script, so consent covers the
 * command and every package script in the project: changing either asks again.
 */
const consentKey = (root: string, argv: string[]) =>
  sha(JSON.stringify({ argv, scripts: allScripts(root) }));

export function hasReleaseConsent(
  root: string,
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const stored = readJson<{ command: string }>(consentFile(root, env));
  return stored?.command === consentKey(root, argv);
}

export function recordReleaseConsent(
  root: string,
  argv: string[],
  env: NodeJS.ProcessEnv = process.env,
): void {
  writeJson(consentFile(root, env), { command: consentKey(root, argv) });
}

export interface ReleaseResult {
  ok: boolean;
  url: string | null;
  tail: string;
}

export interface ReleaseRecord {
  target: Target;
  time: string;
  /** The working tree when the release ran, so a rollback can say what it is undoing. */
  fingerprint: string;
  ok: boolean;
  url: string | null;
}

const releasesFile = (root: string, env: NodeJS.ProcessEnv) =>
  path.join(stateDir(root, env), 'releases.json');

/**
 * Every release is written down (spec §7.1: change logs inspectable), newest last, capped so the
 * file cannot grow without bound. Read with listReleases.
 */
export function recordRelease(root: string, record: ReleaseRecord, env: NodeJS.ProcessEnv): void {
  const file = releasesFile(root, env);
  const list = readJson<ReleaseRecord[]>(file) ?? [];
  list.push(record);
  writeJson(file, list.slice(-50));
}

export function listReleases(root: string, env: NodeJS.ProcessEnv = process.env): ReleaseRecord[] {
  return readJson<ReleaseRecord[]>(releasesFile(root, env)) ?? [];
}

export function runRelease(root: string, argv: string[], env: NodeJS.ProcessEnv): ReleaseResult {
  const out = runSync(argv[0]!, argv.slice(1), {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 30 * 60_000,
    maxBuffer: 32 * 1024 * 1024,
  });
  const text = `${out.stdout ?? ''}\n${out.stderr ?? ''}`;
  // Only what the deploy itself printed; the last https address is usually the deployment.
  const urls = text.match(/https:\/\/[^\s"'<>)]+/g) ?? [];
  return {
    ok: out.status === 0,
    url: out.status === 0 ? (urls.at(-1) ?? null) : null,
    tail: text.trim().split('\n').slice(-10).join('\n'),
  };
}

const ADR_DIRS = ['docs/adr', 'docs/decisions', 'adr', 'doc/adr'];

/** The next decision record, from the spec's template, in the folder the project already uses. */
export function newAdr(root: string, title: string): string {
  const dir = path.join(root, ADR_DIRS.find((d) => existsSync(path.join(root, d))) ?? 'docs/adr');
  mkdirSync(dir, { recursive: true });
  const numbers = readdirSync(dir)
    .map((name) => /^(?:adr-)?(\d{1,4})/i.exec(name)?.[1])
    .filter((n): n is string => !!n)
    .map(Number);
  const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(4, '0');
  const clean =
    title
      .replace(/[^\p{L}\p{N} ,.'’()-]/gu, '')
      .trim()
      .slice(0, 100) || 'Decision';
  const slug =
    clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'decision';
  const file = path.join(dir, `${next}-${slug}.md`);
  if (existsSync(file)) throw new Error(`${path.relative(root, file)} already exists`);
  writeFileSync(
    file,
    `# ADR-${next} — ${clean}

Status: proposed
Date: ${new Date().toISOString().slice(0, 10)}

## Context

The requirement, the constraints that matter, and links to the evidence.

## Options

1. **Option A** — what it is, evidence that it meets the need, its cost.
2. **Option B** — the same.

## Decision

The option chosen, who approved it and when (for a consequential decision).

## Trade-offs

What it gains, what it risks, and why the other options were rejected.

## Verification

The observable result that will show the decision worked.
`,
  );
  return file;
}
