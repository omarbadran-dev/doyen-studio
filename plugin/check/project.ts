import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './config.ts';
import { relativePath } from './platform.ts';

// What a project's relative import may point at. The extensions are built here, not written out, so the
// npm packaging check (scripts/pack-npm.mjs), which looks for Doyen's own references to TypeScript
// files, does not mistake them for one.
const importSuffixes = [
  '',
  ...['ts', 'tsx', 'js', 'jsx'].map((e) => `.${e}`),
  ...['ts', 'tsx'].map((e) => `/index.${e}`),
];

export const sha = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');

/** Runs git with an argv array; '' when git fails or this is not a repository. */
export function git(root: string, args: string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 10_000,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch {
    return '';
  }
}

export const isRepo = (root: string) =>
  git(root, ['rev-parse', '--is-inside-work-tree']).trim() === 'true';

/**
 * Everything the plugin stores lives outside the project, per project, readable only by the
 * user: a repository must not be able to plant an approval or a result.
 */
export function stateDir(root: string, env: NodeJS.ProcessEnv = process.env): string {
  const base = env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
  const dir = path.join(base, 'doyen', sha(path.resolve(root)).slice(0, 16));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage']);

/**
 * Every "scripts" block in the project's package.json files (the root and its workspaces).
 * A build command runs some of them, and package managers add pre- and post-scripts on their own,
 * so consent covers all of them: any change asks again.
 */
export function allScripts(root: string): string {
  const found: [string, unknown][] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 3 || found.length >= 200) return;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    if (names.includes('package.json')) {
      const pkg = readJson<{ scripts?: unknown }>(path.join(dir, 'package.json'));
      found.push([path.relative(root, dir) || '.', pkg?.scripts ?? null]);
    }
    for (const name of names) {
      if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
      const full = path.join(dir, name);
      try {
        if (statSync(full).isDirectory()) walk(full, depth + 1);
      } catch {
        // Unreadable entries are skipped.
      }
    }
  };
  walk(root, 0);
  return sha(JSON.stringify(found.sort((a, b) => a[0].localeCompare(b[0]))));
}

/**
 * What a build would run: the command in .doyen/project.json, or the package's "build" script,
 * plus a fingerprint of every package script it could reach. Consent is tied to all of it.
 */
export function buildScript(root: string): string | null {
  const configured = loadConfig(root).config.build;
  const pkg = readJson<{ scripts?: Record<string, string> }>(path.join(root, 'package.json'));
  const command = configured
    ? `command: ${JSON.stringify(configured)}`
    : typeof pkg?.scripts?.build === 'string'
      ? pkg.scripts.build
      : null;
  return command === null ? null : `${command}\nscripts: ${allScripts(root)}`;
}

/**
 * Building runs the project's own scripts, which a hook must not do on its own authority.
 * Consent is the environment switch (CI, the benchmark) or an approval the user gave for
 * exactly this build script, stored outside the repository.
 */
export function hasBuildConsent(root: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DOYEN_TRUST_BUILD === '1') return true;
  const script = buildScript(root);
  if (script === null) return true;
  const stored = readJson<{ script: string }>(path.join(stateDir(root, env), 'build-consent.json'));
  return stored?.script === sha(script);
}

export function recordBuildConsent(root: string, env: NodeJS.ProcessEnv = process.env): void {
  const script = buildScript(root);
  if (script !== null)
    writeJson(path.join(stateDir(root, env), 'build-consent.json'), { script: sha(script) });
}

/** Identifies the exact state of the working tree, so a check result can be reused. */
export function fingerprint(root: string): string {
  const untracked = git(root, ['ls-files', '--others', '--exclude-standard', '-z'])
    .split('\0')
    .filter(Boolean)
    .map((file) => {
      try {
        const s = statSync(path.join(root, file));
        return `${file}:${s.size}:${s.mtimeMs}`;
      } catch {
        return file;
      }
    });
  return sha(
    [git(root, ['rev-parse', 'HEAD']), git(root, ['diff', 'HEAD']), untracked.join('\n')].join(
      '\0',
    ),
  );
}

export interface Snapshot {
  head: string;
  /** Files that were already modified or untracked when the session began, with their content hash. */
  dirty: Record<string, string>;
}

function dirtyFiles(root: string): string[] {
  return git(root, ['status', '--porcelain', '-z', '--untracked-files=all'])
    .split('\0')
    .filter((entry) => entry.length > 3)
    .map((entry) => entry.slice(3));
}

const hashOf = (root: string, file: string) => {
  try {
    return sha(readFileSync(path.join(root, file)));
  } catch {
    return 'gone';
  }
};

export function snapshot(root: string): Snapshot {
  const dirty: Record<string, string> = {};
  for (const file of dirtyFiles(root).slice(0, 2000)) dirty[file] = hashOf(root, file);
  return { head: git(root, ['rev-parse', 'HEAD']).trim(), dirty };
}

export interface Change {
  files: string[];
  lines: number;
}

/** What this session changed: later commits and edits, minus what was already dirty and untouched. */
export function changedSince(root: string, start: Snapshot): Change {
  const committed = start.head
    ? git(root, ['diff', '--name-only', '-z', start.head, 'HEAD']).split('\0').filter(Boolean)
    : [];
  const files = [...new Set([...committed, ...dirtyFiles(root)])].filter(
    (file) => start.dirty[file] === undefined || start.dirty[file] !== hashOf(root, file),
  );
  let lines = 0;
  const numstat = git(root, ['diff', '--numstat', start.head || 'HEAD']);
  for (const row of numstat.split('\n')) {
    const [added, removed, file] = row.split('\t');
    if (file && files.includes(file)) lines += (Number(added) || 0) + (Number(removed) || 0);
  }
  for (const file of files) {
    if (numstat.includes(`\t${file}`)) continue;
    try {
      // Untracked files are not in a diff; every line of a new file is a changed line.
      lines += readFileSync(path.join(root, file), 'utf8').split('\n').length;
    } catch {
      // Deleted or unreadable: nothing to count.
    }
  }
  return { files, lines };
}

export const hasOwn = (root: string, file: string) => existsSync(path.join(root, file));

/** Directories that conventionally hold code many screens share. */
const SHARED_DIR = /(^|\/)(components?|ui|lib|shared|common|styles?|theme|hooks|contexts?)\//i;

const IMPORT_RE =
  /(?:import\s[^'"]*from\s*|import\s*\(\s*|require\s*\(\s*|from\s*)['"]([^'"]+)['"]/g;

/**
 * Which of the changed files are shared dependencies: imported by three or more other source
 * files, or living in a shared directory. Spec §3.2: several modest edits to a shared component
 * are one significant change, so the stop gate must not treat them as small.
 */
export function sharedFiles(root: string, changed: string[]): string[] {
  const want = new Set(changed.map((f) => f.replace(/\\/g, '/')));
  if (!want.size) return [];
  const importers = new Map<string, number>();
  const srcRe = /\.(jsx?|tsx?|vue|svelte|astro)$/;
  const walk = (dir: string, depth: number) => {
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
      const full = path.join(dir, name);
      let isDir: boolean;
      try {
        const st = statSync(full);
        isDir = st.isDirectory();
        if (!isDir && !srcRe.test(name)) continue;
      } catch {
        continue;
      }
      if (isDir) {
        if (depth < 6) walk(full, depth + 1);
        continue;
      }
      let text: string;
      try {
        text = readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      for (const m of text.matchAll(IMPORT_RE)) {
        const spec = m[1] ?? '';
        if (!spec.startsWith('.')) continue;
        const resolved = path
          .relative(root, path.resolve(path.dirname(full), spec))
          .replace(/\\/g, '/')
          .replace(/\.(jsx?|tsx?|vue|svelte|astro)$/, '');
        for (const ext of importSuffixes) {
          const candidate = resolved + ext;
          if (want.has(candidate)) {
            importers.set(candidate, (importers.get(candidate) ?? 0) + 1);
            break;
          }
        }
      }
    }
  };
  walk(root, 0);
  return changed.filter((f) => {
    const norm = f.replace(/\\/g, '/');
    return (importers.get(norm) ?? 0) >= 3 || SHARED_DIR.test('/' + norm);
  });
}

/**
 * The configured built site is newer than the last commit and every file changed since: building
 * again would give the same pages. Big projects build in minutes, longer than a check may take.
 */
export function freshBuild(root: string): boolean {
  const { siteDir } = loadConfig(root).config;
  if (!siteDir) return false;
  let built: number;
  try {
    built = statSync(path.join(siteDir, 'index.html')).mtimeMs;
  } catch {
    return false;
  }
  const committed = Number(git(root, ['log', '-1', '--format=%ct']).trim()) * 1000 || 0;
  let newest = committed;
  // git names files with / on every system.
  const site = relativePath(root, siteDir) + '/';
  for (const entry of git(root, ['status', '--porcelain', '-z', '--untracked-files=all']).split(
    '\0',
  )) {
    const file = entry.slice(3);
    if (
      !file ||
      file.startsWith(site) ||
      file.startsWith('.doyen/') ||
      file.includes('node_modules/')
    )
      continue;
    try {
      newest = Math.max(newest, statSync(path.join(root, file)).mtimeMs);
    } catch {
      // A deleted file changes the source too; only an existing file has a time to compare.
      newest = Date.now();
    }
  }
  return built >= newest;
}
