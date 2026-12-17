import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  inspectProject,
  installCommand,
  overlaps,
  parseSpec,
  planInstall,
  restoreSnapshot,
  satisfies,
  snapshotFiles,
  verifyDependencies,
  type Lookup,
} from '../../plugin/check/deps.ts';

const project = (files: Record<string, string>) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'doyen-deps-'));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
};

const MONOREPO = {
  'package.json': JSON.stringify({ name: 'root', packageManager: 'pnpm@12.16.1' }),
  'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  'pnpm-workspace.yaml': "packages:\n  - 'apps/*'\n  - packages/*\n",
  'apps/web/package.json': JSON.stringify({
    name: '@acme/web',
    dependencies: { react: '^18.2.0', gsap: '3.15.1', '@acme/shared': 'workspace:*' },
  }),
  'apps/web/node_modules/react/package.json': JSON.stringify({ version: '18.2.0' }),
  'apps/web/tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
  'packages/shared/package.json': JSON.stringify({ name: '@acme/shared' }),
};

const facts =
  (overrides: Record<string, Partial<ReturnType<Lookup> & object>> = {}): Lookup =>
  (name) => ({
    name,
    version: '1.0.0',
    license: 'MIT',
    deprecated: null,
    peerDependencies: {},
    installScripts: [],
    unpackedKb: 100,
    published: '2026-01-01',
    ...overrides[name],
  });

describe('package specs and versions', () => {
  it('reads a name with an optional range and refuses anything else', () => {
    expect(parseSpec('dayjs')).toEqual({ name: 'dayjs', range: 'latest' });
    expect(parseSpec('@scope/pkg@^2.1')).toEqual({ name: '@scope/pkg', range: '^2.1' });
    expect(parseSpec('dayjs; rm -rf /')).toBeNull();
    expect(parseSpec('$(id)')).toBeNull();
  });

  it('checks peer ranges the way package managers do for common forms', () => {
    expect(satisfies('19.3.0', '^19')).toBe(true);
    expect(satisfies('18.2.0', '^19.0.0')).toBe(false);
    expect(satisfies('19.3.0', '>=18 <20')).toBe(true);
    expect(satisfies('1.2.3', '1.x')).toBe(true);
    expect(satisfies('1.2.5', '~1.2.3')).toBe(true);
    expect(satisfies('1.3.0', '~1.2.3')).toBe(false);
    expect(satisfies('3.0.0', '^2 || ^3')).toBe(true);
    expect(satisfies('0.2.5', '^0.2.0')).toBe(true);
    expect(satisfies('0.3.0', '^0.2.0')).toBe(false);
    expect(satisfies('2.5.0', '1.0.0 - 2.9.9')).toBe(true);
    expect(satisfies('1.0.0', 'foo')).toBeNull();
  });
});

describe('the project and its package manager', () => {
  it('finds the workspace root, its manager and its packages from inside a package', () => {
    const root = project(MONOREPO);
    const p = inspectProject(path.join(root, 'apps', 'web', 'src'));
    expect(p.root).toBe(root);
    expect(p.manager).toBe('pnpm');
    expect(p.packages.map((x) => x.name).sort()).toEqual(['@acme/shared', '@acme/web']);
  });

  it('writes the install command each manager expects, in the right package', () => {
    const root = project(MONOREPO);
    const p = inspectProject(root);
    const web = path.join(root, 'apps', 'web');
    expect(installCommand(p, web, ['dayjs'], false)).toEqual([
      'pnpm',
      'add',
      '--filter',
      '@acme/web',
      'dayjs',
    ]);
    expect(installCommand({ ...p, manager: 'npm' }, web, ['dayjs'], true)).toEqual([
      'npm',
      'install',
      '--save-dev',
      '--workspace',
      'apps/web',
      'dayjs',
    ]);
    expect(installCommand({ ...p, manager: 'yarn' }, web, ['dayjs'], false)).toEqual([
      'yarn',
      'workspace',
      '@acme/web',
      'add',
      'dayjs',
    ]);
  });

  it('notices a second engine for the same job', () => {
    expect(overlaps('framer-motion', ['gsap', 'react'])).toEqual([
      'animation engine: already uses gsap',
    ]);
    expect(overlaps('locomotive-scroll', ['lenis'])).toEqual([
      'smooth scrolling: already uses lenis',
    ]);
    expect(overlaps('dayjs', ['gsap'])).toEqual([]);
  });
});

describe('planning an install', () => {
  it('flags peer conflicts, reuse, licences, install scripts and overlaps', () => {
    const root = project(MONOREPO);
    const plan = planInstall(
      path.join(root, 'apps', 'web'),
      ['needs-react19', 'gsap', 'gpl-thing', 'scripted', 'framer-motion'],
      { dev: false },
      facts({
        'needs-react19': { peerDependencies: { react: '^19.0.0' } },
        'gpl-thing': { license: 'GPL-3.0' },
        scripted: { installScripts: ['postinstall'] },
      }),
    );
    const flags = Object.fromEntries(plan.items.map((i) => [i.name, i.flags.join(' | ')]));
    expect(flags['needs-react19']).toContain('needs react ^19.0.0, the project has 18.2.0');
    expect(flags.gsap).toContain('already declared as 3.15.1');
    expect(flags['gpl-thing']).toContain('licence GPL-3.0');
    expect(flags.scripted).toContain('runs code when installed (postinstall)');
    expect(flags['framer-motion']).toContain('animation engine: already uses gsap');
    expect(plan.command.slice(0, 4)).toEqual(['pnpm', 'add', '--filter', '@acme/web']);
    expect(plan.problems).toEqual([]);
  });

  it('refuses to plan when the project has two package managers', () => {
    const root = project({ ...MONOREPO, 'package-lock.json': '{}' });
    const plan = planInstall(root, ['dayjs'], { dev: false }, facts());
    expect(plan.problems.join(' ')).toContain('more than one lockfile');
  });

  it('does not create a new package at a repository root that has none', () => {
    const root = project({
      '.git/HEAD': 'ref: refs/heads/main\n',
      'plugin/package.json': JSON.stringify({ name: 'doyen' }),
      'plugin/package-lock.json': '{}',
      'bench/package.json': JSON.stringify({ name: 'bench' }),
    });
    const plan = planInstall(root, ['dayjs'], { dev: false }, facts());
    expect(plan.problems.join(' ')).toContain('no package.json here');
    expect(plan.problems.join(' ')).toContain('bench, plugin');
  });
});

describe('verifying the project', () => {
  it('finds imports of packages nobody declared, and nothing else', () => {
    const root = project({
      ...MONOREPO,
      'apps/web/node_modules/gsap/package.json': '{}',
      'apps/web/src/a.tsx': [
        "import React from 'react';",
        "import gsap from 'gsap';",
        "import { x } from '@/lib/x';",
        "import { y } from './y';",
        "import fs from 'node:fs';",
        "import { s } from '@acme/shared';",
        "import dayjs from 'dayjs';",
        "const lazy = await import('three');",
      ].join('\n'),
      'apps/web/src/generated/client.ts': "import pg from '@prisma/adapter-pg';",
    });
    const result = verifyDependencies(root);
    const text = result.problems.join(' ');
    expect(text).toContain(
      'apps/web: imports packages it does not declare — dayjs (apps/web/src/a.tsx), three',
    );
    expect(text).not.toContain('adapter-pg');
    expect(text).not.toMatch(/'@\/lib|node:fs|@acme\/shared/);
  });
});

describe('putting files back after a failed install', () => {
  it('never writes outside the project or to anything but a manifest or lockfile', () => {
    const root = project({ 'package.json': '{}' });
    const outside = mkdtempSync(path.join(os.tmpdir(), 'doyen-outside-'));
    const victim = path.join(outside, 'package.json');
    writeFileSync(victim, 'mine');
    const rc = path.join(root, '.bashrc');
    writeFileSync(rc, 'mine');
    const forged = {
      at: 0,
      files: { [victim]: 'pwned', [rc]: 'pwned', [path.join(root, '..', 'package.json')]: 'pwned' },
      after: { [victim]: 'mine', [rc]: 'mine' },
    };
    expect(restoreSnapshot(forged, root)).toEqual([]);
    expect(readFileSync(victim, 'utf8')).toBe('mine');
    expect(readFileSync(rc, 'utf8')).toBe('mine');
    expect(
      restoreSnapshot({ at: 0, files: { [path.join(root, 'package.json')]: 'x' } }, root),
    ).toEqual([]);
  });

  it('restores only what the install changed and nobody touched since', () => {
    const root = project({ 'package.json': '{"a":1}', 'pnpm-lock.yaml': 'v1' });
    const files = [path.join(root, 'package.json'), path.join(root, 'pnpm-lock.yaml')];
    const snap = snapshotFiles(files);
    writeFileSync(files[0]!, '{"a":2}');
    writeFileSync(files[1]!, 'v2');
    snap.after = { [files[0]!]: '{"a":2}', [files[1]!]: 'v2' };
    writeFileSync(files[1]!, 'v3 edited by a person');
    expect(restoreSnapshot(snap, root)).toEqual([files[0]]);
    expect(readFileSync(files[0]!, 'utf8')).toBe('{"a":1}');
    expect(readFileSync(files[1]!, 'utf8')).toBe('v3 edited by a person');
  });
});
