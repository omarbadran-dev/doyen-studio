import { spawnSync } from 'node:child_process';
import { builtinModules } from 'node:module';
import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { relativePath, runSync } from './platform.ts';
import { readJson, stateDir, writeJson } from './project.ts';

export type Manager = 'npm' | 'pnpm' | 'yarn' | 'bun';
const LOCKFILES: [string, Manager][] = [
  ['package-lock.json', 'npm'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
];

interface PackageJson {
  name?: string;
  packageManager?: string;
  workspaces?: string[] | { packages?: string[] };
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

export interface Project {
  /** The folder with the lockfile and the workspace definition. */
  root: string;
  manager: Manager | null;
  /** From package.json "packageManager", e.g. "pnpm@12.16.1". */
  declared: string | null;
  lockfiles: string[];
  packages: { dir: string; name: string }[];
}

const SAFE_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/i;
const SAFE_RANGE = /^[\w.^~<>=*|\s-]{1,40}$/;

/** "dayjs", "dayjs@^1.11", "@scope/pkg@2" → name and range. */
export function parseSpec(spec: string): { name: string; range: string } | null {
  const at = spec.lastIndexOf('@');
  const name = at > 0 ? spec.slice(0, at) : spec;
  const range = at > 0 ? spec.slice(at + 1) : 'latest';
  if (!SAFE_NAME.test(name) || !SAFE_RANGE.test(range)) return null;
  return { name, range };
}

/** The nearest folder at or above `start` that holds a lockfile or a workspace definition. */
export function findProjectRoot(start: string): string {
  let dir = path.resolve(start);
  for (;;) {
    const names = existsSync(dir) ? readdirSync(dir) : [];
    const pkg = readJson<PackageJson>(path.join(dir, 'package.json'));
    if (
      names.some((n) => LOCKFILES.some(([file]) => file === n)) ||
      names.includes('pnpm-workspace.yaml') ||
      pkg?.workspaces
    ) {
      return dir;
    }
    if (names.includes('.git')) return dir;
    const up = path.dirname(dir);
    if (up === dir) return path.resolve(start);
    dir = up;
  }
}

function workspaceGlobs(root: string): string[] {
  const pkg = readJson<PackageJson>(path.join(root, 'package.json'));
  const fromPkg = Array.isArray(pkg?.workspaces)
    ? pkg.workspaces
    : (pkg?.workspaces?.packages ?? []);
  const yaml = path.join(root, 'pnpm-workspace.yaml');
  const fromYaml: string[] = [];
  if (existsSync(yaml)) {
    let inPackages = false;
    for (const line of readFileSync(yaml, 'utf8').split(/\r?\n/)) {
      if (/^packages\s*:/.test(line)) inPackages = true;
      else if (/^\S/.test(line)) inPackages = false;
      else if (inPackages) {
        const m = /^\s*-\s*['"]?([^'"#]+?)['"]?\s*(#.*)?$/.exec(line);
        if (m) fromYaml.push(m[1]!.trim());
      }
    }
  }
  return [...fromPkg, ...fromYaml];
}

/** Workspace packages from "apps/*" style globs (one level, which is what projects use). */
function workspacePackages(root: string): { dir: string; name: string }[] {
  const out: { dir: string; name: string }[] = [];
  for (const glob of workspaceGlobs(root)) {
    if (glob.startsWith('!')) continue;
    const dirs = glob.endsWith('/*')
      ? (() => {
          const base = path.join(root, glob.slice(0, -2));
          return existsSync(base) ? readdirSync(base).map((n) => path.join(base, n)) : [];
        })()
      : [path.join(root, glob)];
    for (const dir of dirs) {
      const pkg = readJson<PackageJson>(path.join(dir, 'package.json'));
      if (pkg) out.push({ dir, name: pkg.name ?? path.basename(dir) });
    }
  }
  return out;
}

export function inspectProject(start: string): Project {
  const root = findProjectRoot(start);
  const lockfiles = LOCKFILES.filter(([file]) => existsSync(path.join(root, file))).map(([f]) => f);
  const declared = readJson<PackageJson>(path.join(root, 'package.json'))?.packageManager ?? null;
  const fromDeclared = declared ? (declared.split('@')[0] as Manager) : null;
  const fromLock = LOCKFILES.find(([file]) => lockfiles.includes(file))?.[1] ?? null;
  return {
    root,
    manager:
      fromDeclared && ['npm', 'pnpm', 'yarn', 'bun'].includes(fromDeclared)
        ? fromDeclared
        : fromLock,
    declared,
    lockfiles,
    packages: workspacePackages(root),
  };
}

/** The package a dependency belongs to: the nearest package.json from `dir` up to the project root. */
export function owningPackage(project: Project, dir: string): string {
  let current = path.resolve(dir);
  while (current.startsWith(project.root)) {
    if (existsSync(path.join(current, 'package.json'))) return current;
    if (current === project.root) break;
    current = path.dirname(current);
  }
  return project.root;
}

export function installCommand(
  project: Project,
  target: string,
  specs: string[],
  dev: boolean,
): string[] {
  const manager = project.manager ?? 'npm';
  const inWorkspace = target !== project.root;
  const name = readJson<PackageJson>(path.join(target, 'package.json'))?.name;
  if (manager === 'pnpm') {
    return [
      'pnpm',
      'add',
      ...(dev ? ['-D'] : []),
      ...(inWorkspace && name ? ['--filter', name] : []),
      ...specs,
    ];
  }
  if (manager === 'yarn') {
    return inWorkspace && name
      ? ['yarn', 'workspace', name, 'add', ...(dev ? ['-D'] : []), ...specs]
      : ['yarn', 'add', ...(dev ? ['-D'] : []), ...specs];
  }
  if (manager === 'bun') return ['bun', 'add', ...(dev ? ['-d'] : []), ...specs];
  return [
    'npm',
    'install',
    ...(dev ? ['--save-dev'] : []),
    ...(inWorkspace ? ['--workspace', relativePath(project.root, target)] : []),
    ...specs,
  ];
}

// Engines that should not be doubled: a second one usually means two systems fighting over the
// same property, or twice the weight for the same job.
const FAMILIES: [string, string[]][] = [
  [
    'animation engine',
    [
      'gsap',
      'framer-motion',
      'motion',
      'animejs',
      'react-spring',
      '@react-spring/web',
      'popmotion',
    ],
  ],
  ['smooth scrolling', ['lenis', '@studio-freight/lenis', 'locomotive-scroll']],
  ['3D engine', ['three', 'babylonjs', '@babylonjs/core', 'playcanvas', 'ogl']],
  [
    'date picker',
    [
      'react-datepicker',
      'react-day-picker',
      'flatpickr',
      '@mui/x-date-pickers',
      'vanilla-calendar-pro',
    ],
  ],
  ['form library', ['react-hook-form', 'formik', '@tanstack/react-form', 'final-form']],
  [
    'CSS framework',
    ['tailwindcss', 'bootstrap', 'bulma', '@chakra-ui/react', '@mui/material', 'antd'],
  ],
  [
    'carousel',
    [
      'swiper',
      'embla-carousel',
      'embla-carousel-react',
      'keen-slider',
      'slick-carousel',
      'react-slick',
    ],
  ],
  ['data fetching', ['@tanstack/react-query', 'swr', 'axios']],
  ['state manager', ['redux', '@reduxjs/toolkit', 'zustand', 'jotai', 'mobx', 'valtio']],
];

export function overlaps(name: string, existing: string[]): string[] {
  const out: string[] = [];
  for (const [family, members] of FAMILIES) {
    if (!members.includes(name)) continue;
    const already = existing.filter((d) => d !== name && members.includes(d));
    if (already.length) out.push(`${family}: already uses ${already.join(', ')}`);
  }
  return out;
}

// --- a small semver check, enough to say whether a peer range admits the installed version ---
type V = [number, number, number];
const parseV = (s: string): V | null => {
  const m = /^\s*v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?/.exec(s);
  if (!m) return null;
  const n = (x: string | undefined) => (x === undefined || x === 'x' || x === '*' ? 0 : Number(x));
  return [n(m[1]), n(m[2]), n(m[3])];
};
const cmp = (a: V, b: V) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function comparator(version: V, c: string): boolean | null {
  c = c.trim();
  if (!c || c === '*' || c === 'x' || c === 'latest') return true;
  const m = /^(\^|~|>=|<=|>|<|=)?\s*(.+)$/.exec(c);
  if (!m) return null;
  const op = m[1] ?? '';
  const raw = m[2]!;
  const v = parseV(raw);
  if (!v) return null;
  const parts = raw.split('.').length;
  const wild = /[x*]/.test(raw) || parts < 3;
  if (op === '^') {
    const upper: V = v[0] > 0 ? [v[0] + 1, 0, 0] : v[1] > 0 ? [0, v[1] + 1, 0] : [0, 0, v[2] + 1];
    return cmp(version, v) >= 0 && cmp(version, upper) < 0;
  }
  if (op === '~') return cmp(version, v) >= 0 && cmp(version, [v[0], v[1] + 1, 0]) < 0;
  if (op === '>=') return cmp(version, v) >= 0;
  if (op === '>') return cmp(version, v) > 0;
  if (op === '<=') return cmp(version, v) <= 0;
  if (op === '<') return cmp(version, v) < 0;
  if (wild) {
    if (parts === 1 || /^\d+\.[x*]/.test(raw)) return version[0] === v[0];
    return version[0] === v[0] && version[1] === v[1];
  }
  return cmp(version, v) === 0;
}

/** null when the range is written in a way this small checker does not read. */
export function satisfies(version: string, range: string): boolean | null {
  const v = parseV(version);
  if (!v) return null;
  let unknown = false;
  for (const alternative of range.split('||')) {
    const hyphen = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(alternative);
    const parts = hyphen ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`] : alternative.trim().split(/\s+/);
    const results = parts.map((p) => comparator(v, p));
    if (results.some((r) => r === null)) {
      unknown = true;
      continue;
    }
    if (results.every(Boolean)) return true;
  }
  return unknown ? null : false;
}

// --- registry facts ---
export interface RegistryFacts {
  name: string;
  version: string;
  license: string | null;
  deprecated: string | null;
  peerDependencies: Record<string, string>;
  installScripts: string[];
  unpackedKb: number | null;
  published: string | null;
}

export type Lookup = (name: string, range: string, cwd: string) => RegistryFacts | null;

/** Asks the configured registry through the package manager's own client (respects .npmrc). */
export const npmLookup: Lookup = (name, range, cwd) => {
  try {
    const out = runSync(
      'npm',
      [
        'view',
        `${name}@${range}`,
        'name',
        'version',
        'license',
        'deprecated',
        'peerDependencies',
        'peerDependenciesMeta',
        'scripts',
        'dist.unpackedSize',
        'time',
        '--json',
      ],
      { cwd, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    if (out.status !== 0) return null;
    let data = JSON.parse(out.stdout) as Record<string, unknown> | Record<string, unknown>[];
    if (Array.isArray(data)) data = data.at(-1) ?? {};
    const scripts = (data.scripts ?? {}) as Record<string, string>;
    const time = (data.time ?? {}) as Record<string, string>;
    const version = String(data.version ?? '');
    return {
      name: String(data.name ?? name),
      version,
      license: typeof data.license === 'string' ? data.license : null,
      deprecated: typeof data.deprecated === 'string' ? data.deprecated : null,
      // Optional peers are the package's integrations with other tools, not requirements.
      peerDependencies: Object.fromEntries(
        Object.entries((data.peerDependencies ?? {}) as Record<string, string>).filter(
          ([peer]) =>
            !((data.peerDependenciesMeta ?? {}) as Record<string, { optional?: boolean }>)[peer]
              ?.optional,
        ),
      ),
      installScripts: ['preinstall', 'install', 'postinstall'].filter((s) => scripts[s]),
      unpackedKb:
        typeof data['dist.unpackedSize'] === 'number'
          ? Math.round((data['dist.unpackedSize'] as number) / 1024)
          : null,
      published: time[version]?.slice(0, 10) ?? null,
    };
  } catch {
    return null;
  }
};

const PERMISSIVE =
  /^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD|Unlicense|CC0-1\.0|BlueOak-1\.0\.0|Zlib|Python-2\.0)$/i;

export interface PlanItem {
  spec: string;
  name: string;
  facts: RegistryFacts | null;
  alreadyDeclared: string | null;
  flags: string[];
}

export interface Plan {
  project: Project;
  target: string;
  command: string[];
  files: string[];
  items: PlanItem[];
  problems: string[];
}

function installedVersion(target: string, root: string, name: string): string | null {
  for (const dir of [target, root]) {
    const pkg = readJson<{ version?: string }>(
      path.join(dir, 'node_modules', name, 'package.json'),
    );
    if (pkg?.version) return pkg.version;
  }
  return null;
}

export function planInstall(
  cwd: string,
  specs: string[],
  options: { dev: boolean; workspace?: string },
  lookup: Lookup = npmLookup,
): Plan {
  const project = inspectProject(cwd);
  const problems: string[] = [];
  let target = owningPackage(project, cwd);
  if (options.workspace) {
    // Typed as a name, or as a folder with whichever slash the person's system uses.
    const folder = options.workspace.split(path.sep).join('/');
    const match = project.packages.find(
      (p) => p.name === options.workspace || relativePath(project.root, p.dir) === folder,
    );
    if (match) target = match.dir;
    else problems.push(`no workspace package "${options.workspace}"`);
  }
  if (!existsSync(path.join(target, 'package.json'))) {
    // Installing here would start a new package by accident; name the ones that exist instead.
    const nested = readdirSync(target, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== 'node_modules' && !d.name.startsWith('.'))
      .filter((d) => existsSync(path.join(target, d.name, 'package.json')))
      .map((d) => d.name)
      .sort();
    problems.push(
      nested.length
        ? `no package.json here; this folder holds the packages ${nested.join(', ')}: run from the one that needs it`
        : 'no package.json here: create the package first, or run from the folder that has one',
    );
  }
  if (project.lockfiles.length > 1) {
    problems.push(
      `more than one lockfile (${project.lockfiles.join(', ')}): decide which package manager the project uses before adding anything`,
    );
  }
  if (project.manager && project.declared && project.lockfiles.length === 1) {
    const lockManager = LOCKFILES.find(([f]) => f === project.lockfiles[0])?.[1];
    if (lockManager && lockManager !== project.manager) {
      problems.push(
        `package.json declares ${project.declared} but the lockfile is ${project.lockfiles[0]}`,
      );
    }
  }
  const pkg = readJson<PackageJson>(path.join(target, 'package.json')) ?? {};
  const declaredDeps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies };
  const existing = Object.keys(declaredDeps);
  const items: PlanItem[] = [];
  for (const spec of specs) {
    const parsed = parseSpec(spec);
    if (!parsed) {
      problems.push(
        `"${spec.replace(/[^\w@./^~<>=*-]/g, '').slice(0, 40)}" is not a package name with an optional version`,
      );
      continue;
    }
    const flags: string[] = [];
    const already = declaredDeps[parsed.name] ?? null;
    if (already)
      flags.push(`already declared as ${already}: reuse it, or say why the version must change`);
    const facts = lookup(parsed.name, parsed.range, project.root);
    if (!facts)
      flags.push('not found in the registry, or the registry could not be reached: not checked');
    else {
      if (facts.deprecated) flags.push(`deprecated: ${facts.deprecated.slice(0, 120)}`);
      if (!facts.license) flags.push('no licence declared');
      else if (!PERMISSIVE.test(facts.license))
        flags.push(`licence ${facts.license}: check it allows this use`);
      if (facts.installScripts.length)
        flags.push(`runs code when installed (${facts.installScripts.join(', ')}); read it first`);
      for (const [peer, range] of Object.entries(facts.peerDependencies)) {
        const have = installedVersion(target, project.root, peer);
        if (!have) {
          if (!declaredDeps[peer])
            flags.push(`needs ${peer} ${range}, which the project does not have`);
          continue;
        }
        const ok = satisfies(have, range);
        if (ok === false) flags.push(`needs ${peer} ${range}, the project has ${have}`);
        if (ok === null) flags.push(`needs ${peer} ${range} (could not compare with ${have})`);
      }
      if (facts.unpackedKb && facts.unpackedKb > 5000)
        flags.push(`large: ${Math.round(facts.unpackedKb / 1024)} MB unpacked`);
    }
    flags.push(...overlaps(parsed.name, existing));
    items.push({ spec, name: parsed.name, facts, alreadyDeclared: already, flags });
  }
  const lock = project.lockfiles[0];
  return {
    project,
    target,
    command: installCommand(
      project,
      target,
      items.map((i) => i.spec),
      options.dev,
    ),
    files: [path.join(target, 'package.json'), ...(lock ? [path.join(project.root, lock)] : [])],
    items,
    problems,
  };
}

export function renderPlan(plan: Plan): string {
  const rel = (p: string) => relativePath(plan.project.root, p) || '.';
  const lines = [
    `doyen deps plan: ${plan.items.map((i) => i.spec).join(', ') || 'nothing'} → ${rel(plan.target)} (${plan.project.manager ?? 'npm, no lockfile yet'})`,
    `  command: ${plan.command.join(' ')}`,
    `  changes: ${plan.files.map(rel).join(', ')}`,
  ];
  for (const item of plan.items) {
    const f = item.facts;
    lines.push(
      f
        ? `  ${item.name}: ${f.version} · licence ${f.license ?? 'none'} · ${f.unpackedKb ? `${f.unpackedKb} KB unpacked` : 'size unknown'}${f.published ? ` · published ${f.published}` : ''}`
        : `  ${item.name}: no registry facts`,
    );
    for (const flag of item.flags) lines.push(`    ! ${flag}`);
  }
  for (const problem of plan.problems) lines.push(`  PROBLEM ${problem}`);
  lines.push(
    plan.problems.length
      ? '  Not installable until the problems above are settled.'
      : "  A new dependency needs the user's approval. Install it with: doyen deps add " +
          plan.items.map((i) => i.spec).join(' '),
  );
  return lines.join('\n');
}

// --- install with a snapshot, then verify ---
interface Snapshot {
  at: number;
  files: Record<string, string | null>;
  after?: Record<string, string | null>;
}

const readOrNull = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

export function snapshotFiles(files: string[]): Snapshot {
  return { at: Date.now(), files: Object.fromEntries(files.map((f) => [f, readOrNull(f)])) };
}

/**
 * Puts back files the install changed, but only where they still hold exactly what the install
 * left: a later edit by a person is never overwritten.
 */
const RESTORABLE = new Set(['package.json', ...LOCKFILES.map(([file]) => file)]);

/** Only a manifest or a lockfile inside the project, after following links, is ever written back. */
function insideProject(root: string, file: string): boolean {
  if (!RESTORABLE.has(path.basename(file))) return false;
  try {
    const realRoot = realpathSync(root);
    const realDir = realpathSync(path.dirname(file));
    if (existsSync(file) && lstatSync(file).isSymbolicLink()) return false;
    return realDir === realRoot || realDir.startsWith(realRoot + path.sep);
  } catch {
    return false;
  }
}

/**
 * Puts back files the install changed, but only where they still hold exactly what the install
 * left: a later edit by a person is never overwritten. The saved snapshot is treated as untrusted:
 * it must record what the install left, and only the project's manifests and lockfiles qualify.
 */
export function restoreSnapshot(snapshot: Snapshot, root: string): string[] {
  const restored: string[] = [];
  if (!snapshot.after || typeof snapshot.files !== 'object') return restored;
  for (const [file, before] of Object.entries(snapshot.files)) {
    if (typeof before !== 'string' || !insideProject(root, file)) continue;
    const now = readOrNull(file);
    if (now === before || now !== snapshot.after[file]) continue;
    writeFileSync(file, before);
    restored.push(file);
  }
  return restored;
}

export interface AddResult {
  ok: boolean;
  output: string;
  installed: Record<string, string | null>;
  restored: string[];
  resolves: Record<string, boolean>;
}

export function addDependencies(plan: Plan, env: NodeJS.ProcessEnv): AddResult {
  const snapshot = snapshotFiles(plan.files);
  const [cmd, ...args] = plan.command;
  const out = runSync(cmd!, args, {
    cwd: plan.project.root,
    env,
    encoding: 'utf8',
    timeout: 600_000,
  });
  const output = `${out.stdout ?? ''}${out.stderr ?? ''}`.trim().split('\n').slice(-8).join('\n');
  snapshot.after = Object.fromEntries(plan.files.map((f) => [f, readOrNull(f)]));
  writeJson(path.join(stateDir(plan.project.root), 'deps-last.json'), snapshot);
  const installed: Record<string, string | null> = {};
  const resolves: Record<string, boolean> = {};
  for (const item of plan.items) {
    installed[item.name] = installedVersion(plan.target, plan.project.root, item.name);
    resolves[item.name] = resolvesFrom(plan.target, item.name);
  }
  if (out.status !== 0) {
    return {
      ok: false,
      output,
      installed,
      restored: restoreSnapshot(snapshot, plan.project.root),
      resolves,
    };
  }
  return { ok: Object.values(resolves).every(Boolean), output, installed, restored: [], resolves };
}

/** Resolves an import from the package's folder without running the package's code. */
export function resolvesFrom(dir: string, name: string): boolean {
  const out = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `import.meta.resolve(${JSON.stringify(name)})`],
    { cwd: dir, encoding: 'utf8', timeout: 20_000 },
  );
  if (out.status === 0) return true;
  // Packages that export only subpaths or only types still count when their folder is installed.
  let current = dir;
  for (;;) {
    if (existsSync(path.join(current, 'node_modules', name, 'package.json'))) return true;
    const up = path.dirname(current);
    if (up === current) return false;
    current = up;
  }
}

export function restoreLast(root: string): string[] {
  const snapshot = readJson<Snapshot>(path.join(stateDir(root), 'deps-last.json'));
  return snapshot ? restoreSnapshot(snapshot, root) : [];
}

// --- verify the project's dependencies against its source ---
const IMPORT =
  /(?:^|[^\w$.])(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|[^\w$.])import\s*\(\s*['"]([^'"]+)['"]\s*\)|(?:^|[^\w$.])import\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/gm;
const BUILTINS = new Set(builtinModules.flatMap((m) => [m, `node:${m}`]));

export function bareName(specifier: string): string | null {
  if (/^[./#~]|^[a-z]+:/i.test(specifier) && !specifier.startsWith('node:')) return null;
  if (BUILTINS.has(specifier) || BUILTINS.has(specifier.split('/')[0]!)) return null;
  const parts = specifier.split('/');
  const name = specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]!;
  return SAFE_NAME.test(name) ? name : null;
}

function aliases(dir: string): string[] {
  const tsconfig = readJson<{ compilerOptions?: { paths?: Record<string, unknown> } }>(
    path.join(dir, 'tsconfig.json'),
  );
  return Object.keys(tsconfig?.compilerOptions?.paths ?? {}).map((k) => k.replace(/\/?\*$/, ''));
}

function sourceFiles(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 8 || out.length > 4000) return out;
  for (const name of readdirSync(dir)) {
    if (
      name === 'node_modules' ||
      // Generated code (a Prisma client, an API client) is not something to fix by hand.
      name === 'generated' ||
      name.startsWith('.') ||
      ['dist', 'build', 'out', 'coverage'].includes(name)
    )
      continue;
    const full = path.join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) sourceFiles(full, out, depth + 1);
    else if (/\.(m?[jt]sx?|cjs|vue|svelte|astro)$/.test(name) && info.size < 512_000)
      out.push(full);
  }
  return out;
}

export interface VerifyResult {
  project: Project;
  problems: string[];
  notes: string[];
}

export function verifyDependencies(cwd: string): VerifyResult {
  const project = inspectProject(cwd);
  const problems: string[] = [];
  const notes: string[] = [];
  if (project.lockfiles.length > 1)
    problems.push(`more than one lockfile: ${project.lockfiles.join(', ')}`);
  if (!project.lockfiles.length) notes.push('no lockfile: installs are not reproducible');
  const packages = project.packages.length ? project.packages.map((p) => p.dir) : [project.root];
  if (!packages.includes(project.root) && existsSync(path.join(project.root, 'package.json')))
    packages.unshift(project.root);
  const rootPkg = readJson<PackageJson>(path.join(project.root, 'package.json')) ?? {};
  const rootDeps = { ...rootPkg.dependencies, ...rootPkg.devDependencies };
  const workspaceNames = new Set(project.packages.map((p) => p.name));
  for (const dir of packages) {
    const pkg = readJson<PackageJson>(path.join(dir, 'package.json')) ?? {};
    const declared = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    };
    const label = relativePath(project.root, dir) || '.';
    const missing = Object.keys(declared).filter(
      (name) =>
        !declared[name]!.startsWith('workspace:') && !resolvesInstalled(dir, project.root, name),
    );
    if (missing.length && existsSync(path.join(project.root, 'node_modules'))) {
      problems.push(
        `${label}: declared but not installed — ${missing.slice(0, 8).join(', ')} (run the project's install)`,
      );
    } else if (missing.length) notes.push(`${label}: dependencies are not installed yet`);
    if (dir === project.root && packages.length > 1) continue;
    const skip = new Set([...aliases(dir), ...aliases(project.root)]);
    const undeclared = new Map<string, string>();
    for (const file of sourceFiles(dir)) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(IMPORT)) {
        const specifier = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
        if (
          !specifier ||
          [...skip].some((a) => a && (specifier === a || specifier.startsWith(`${a}/`)))
        )
          continue;
        const name = bareName(specifier);
        if (
          !name ||
          declared[name] ||
          rootDeps[name] ||
          workspaceNames.has(name) ||
          name === pkg.name
        )
          continue;
        if (!undeclared.has(name)) undeclared.set(name, relativePath(project.root, file));
      }
    }
    if (undeclared.size) {
      problems.push(
        `${label}: imports packages it does not declare — ${[...undeclared]
          .slice(0, 6)
          .map(([n, f]) => `${n} (${f})`)
          .join(', ')}`,
      );
    }
  }
  return { project, problems, notes };
}

function resolvesInstalled(dir: string, root: string, name: string): boolean {
  let current = dir;
  while (current.startsWith(root)) {
    if (existsSync(path.join(current, 'node_modules', name))) return true;
    if (current === root) break;
    current = path.dirname(current);
  }
  return false;
}
