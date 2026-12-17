import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { envValue, pathDirs, runSync } from '../check/platform.ts';

export const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..');
const MARKETPLACE = 'doyen-local';
const PLUGIN = `doyen@${MARKETPLACE}`;
const COMMANDS = ['doyen', 'doyen-check'];

export type Target = 'cli' | 'claude' | 'codex';
export interface Step {
  target: Target;
  ok: boolean;
  text: string;
}

/** Runs an installer command with an argument list (no shell) and keeps its last lines. */
function run(cmd: string, args: string[], env: NodeJS.ProcessEnv) {
  const out = runSync(cmd, args, { encoding: 'utf8', env, timeout: 120_000 });
  const text = `${out.stdout ?? ''}${out.stderr ?? ''}`.trim().split(/\r?\n/).slice(-3).join(' ');
  return { ok: out.status === 0, missing: out.error !== undefined, text };
}

const has = (cmd: string, env: NodeJS.ProcessEnv) => !run(cmd, ['--version'], env).missing;

function onPath(dir: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform): boolean {
  const same = (folder: string) => {
    const full = path.resolve(folder).replace(/[\\/]+$/, '');
    return platform === 'win32' ? full.toLowerCase() : full;
  };
  return pathDirs(env, platform).some((entry) => same(entry) === same(dir));
}

export function binDir(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform,
): string {
  if (env.DOYEN_BIN_DIR) return env.DOYEN_BIN_DIR;
  // ~/.local/bin is rarely on PATH on Windows; npm's global folder is, wherever Node came with npm.
  const appData = platform === 'win32' ? envValue(env, 'APPDATA', platform) : undefined;
  const npm = appData ? path.join(appData, 'npm') : null;
  if (npm && onPath(npm, env, platform)) return npm;
  return path.join(env.HOME || os.homedir(), '.local', 'bin');
}

const MARK = 'Written by doyen install; doyen uninstall removes it.';

/**
 * The files that make a command on Windows, which cannot start a script from its first line and
 * only lets administrators make links: a .cmd for PowerShell and cmd.exe, and a shell script for
 * Git Bash, the shell Claude Code uses there.
 */
export function windowsScripts(name: string, target: string): [string, string][] {
  const batch = [
    '@echo off',
    `rem ${MARK}`,
    'setlocal',
    // cmd.exe reads this file in the console's code page, which cannot spell every folder name.
    ...(/[^\x20-\x7e]/.test(target) ? ['chcp 65001 >nul'] : []),
    'rem node.exe from PATH only, never one lying in the folder this is run from.',
    'for %%I in (node.exe) do set "NODE_EXE=%%~$PATH:I"',
    'if not defined NODE_EXE (echo doyen: Node.js was not found on PATH 1>&2 & exit /b 2)',
    'rem (goto) leaves this file first, since `doyen uninstall` deletes it while it runs.',
    `(goto) 2>nul & "%NODE_EXE%" "${target.replaceAll('%', '%%')}" %*`,
    '',
  ].join('\r\n');
  const shell = `#!/bin/sh\n# ${MARK}\nexec node '${target.replaceAll('\\', '/').replaceAll("'", `'\\''`)}' "$@"\n`;
  return [
    [`${name}.cmd`, batch],
    [name, shell],
  ];
}

/** One file `install cli` puts in the bin folder. */
interface Launcher {
  file: string;
  state: () => 'absent' | 'ours' | 'other';
  create: () => void;
}

function launchers(dir: string, name: string): Launcher[] {
  const target = path.join(PACKAGE_ROOT, 'bin', name);
  if (process.platform === 'win32') {
    return windowsScripts(name, target).map(([fileName, text]) => {
      const file = path.join(dir, fileName);
      return {
        file,
        state: () =>
          !existsSync(file) ? 'absent' : readFileSync(file, 'utf8') === text ? 'ours' : 'other',
        create: () => writeFileSync(file, text, { flag: 'wx' }),
      };
    });
  }
  const file = path.join(dir, name);
  return [
    {
      file,
      state: () => {
        try {
          const points =
            lstatSync(file).isSymbolicLink() && path.resolve(dir, readlinkSync(file)) === target;
          return points ? 'ours' : 'other';
        } catch {
          return 'absent';
        }
      },
      create: () => symlinkSync(target, file),
    },
  ];
}

function linkCommands(env: NodeJS.ProcessEnv, remove: boolean): Step {
  const dir = binDir(env);
  const results: string[] = [];
  let ok = true;
  for (const { file, state, create } of COMMANDS.flatMap((name) => launchers(dir, name))) {
    const now = state();
    if (remove) {
      if (now === 'ours') {
        unlinkSync(file);
        results.push(`removed ${file}`);
      }
      continue;
    }
    if (now === 'ours') results.push(`${file} already points here`);
    else if (now === 'other') {
      ok = false;
      results.push(`${file} exists and is not doyen's; left alone`);
    } else {
      mkdirSync(dir, { recursive: true });
      create();
      results.push(`added ${file}`);
    }
  }
  // The live console's packages, exactly as locked, with no install scripts run.
  if (!remove && !existsSync(path.join(PACKAGE_ROOT, 'node_modules', 'ink'))) {
    const npm = run(
      'npm',
      ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--prefix', PACKAGE_ROOT],
      env,
    );
    results.push(
      npm.ok
        ? 'installed the console packages'
        : `console packages not installed (${npm.text}); other commands work without them`,
    );
  }
  if (!remove && !onPath(dir, env, process.platform)) {
    results.push(`${dir} is not on PATH; add it to use \`doyen\` anywhere`);
  }
  return { target: 'cli', ok, text: results.join('; ') || 'nothing to remove' };
}

function claude(env: NodeJS.ProcessEnv, remove: boolean): Step {
  if (!has('claude', env))
    return { target: 'claude', ok: true, text: 'Claude Code not found; skipped' };
  if (remove) {
    const a = run('claude', ['plugin', 'uninstall', PLUGIN], env);
    const b = run('claude', ['plugin', 'marketplace', 'remove', MARKETPLACE], env);
    return {
      target: 'claude',
      ok: true,
      text: `plugin: ${a.ok ? 'removed' : a.text}; marketplace: ${b.ok ? 'removed' : b.text}`,
    };
  }
  const added = run('claude', ['plugin', 'marketplace', 'add', PACKAGE_ROOT], env);
  if (!added.ok && !/already/i.test(added.text)) {
    return { target: 'claude', ok: false, text: `marketplace add failed: ${added.text}` };
  }
  const installed = run('claude', ['plugin', 'install', PLUGIN], env);
  return {
    target: 'claude',
    ok: installed.ok,
    text: installed.ok
      ? 'plugin installed; new Claude Code sessions load it'
      : `install failed: ${installed.text}`,
  };
}

function codex(env: NodeJS.ProcessEnv, remove: boolean): Step {
  if (!has('codex', env)) return { target: 'codex', ok: true, text: 'Codex not found; skipped' };
  if (remove) {
    const a = run('codex', ['plugin', 'remove', PLUGIN], env);
    const b = run('codex', ['plugin', 'marketplace', 'remove', MARKETPLACE], env);
    return {
      target: 'codex',
      ok: true,
      text: `plugin: ${a.ok ? 'removed' : a.text}; marketplace: ${b.ok ? 'removed' : b.text}`,
    };
  }
  const added = run('codex', ['plugin', 'marketplace', 'add', PACKAGE_ROOT], env);
  if (!added.ok && !/already/i.test(added.text)) {
    return { target: 'codex', ok: false, text: `marketplace add failed: ${added.text}` };
  }
  const installed = run('codex', ['plugin', 'add', PLUGIN], env);
  return {
    target: 'codex',
    ok: installed.ok,
    text: installed.ok
      ? 'plugin installed. Codex runs plugin hooks only after you trust them: open Codex and run /hooks once'
      : `install failed: ${installed.text}`,
  };
}

export function install(targets: Target[], env: NodeJS.ProcessEnv, remove = false): Step[] {
  const steps: Step[] = [];
  if (targets.includes('cli')) steps.push(linkCommands(env, remove));
  if (targets.includes('claude')) steps.push(claude(env, remove));
  if (targets.includes('codex')) steps.push(codex(env, remove));
  return steps;
}

export interface InstallState {
  cli: boolean;
  claude: boolean | null;
  codex: boolean | null;
}

/** What is installed, for doctor. null means the agent itself is not there. */
export function installState(env: NodeJS.ProcessEnv): InstallState {
  const dir = binDir(env);
  const link = path.join(dir, 'doyen');
  let cli: boolean;
  if (process.platform === 'win32') {
    // The .cmd, which is what a Windows terminal runs.
    cli = launchers(dir, 'doyen')[0]!.state() === 'ours';
  } else {
    try {
      cli = path.resolve(dir, readlinkSync(link)) === path.join(PACKAGE_ROOT, 'bin', 'doyen');
    } catch {
      cli = existsSync(link);
    }
  }
  const listed = (cmd: string, args: string[]) => {
    if (!has(cmd, env)) return null;
    const out = runSync(cmd, args, { encoding: 'utf8', env, timeout: 60_000 });
    return /\bdoyen\b/.test(`${out.stdout}`);
  };
  return {
    cli,
    claude: listed('claude', ['plugin', 'list']),
    codex: listed('codex', ['plugin', 'list']),
  };
}
