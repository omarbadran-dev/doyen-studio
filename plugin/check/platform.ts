import {
  execFile,
  spawnSync,
  type SpawnSyncOptionsWithStringEncoding,
  type SpawnSyncReturns,
} from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';

/** Where Windows differs from Linux and macOS when doyen runs other programs. */

/** An environment variable. Windows ignores the case of the name (it says `Path`). */
export function envValue(
  env: NodeJS.ProcessEnv,
  name: string,
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  if (env[name] !== undefined || platform !== 'win32') return env[name];
  const key = Object.keys(env).find((k) => k.toUpperCase() === name.toUpperCase());
  return key === undefined ? undefined : env[key];
}

/** A path relative to a folder, written with / on every system: for reports and project files. */
export const relativePath = (from: string, to: string) =>
  path.relative(from, to).split(path.sep).join('/');

/** The folders on PATH, in order. */
export function pathDirs(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform,
): string[] {
  return (envValue(env, 'PATH', platform) ?? '')
    .split(platform === 'win32' ? ';' : ':')
    .map((dir) => (platform === 'win32' ? dir.replace(/"/g, '') : dir))
    .filter(Boolean);
}

const isFile = (file: string) => {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

const RUNNABLE = ['.com', '.exe', '.bat', '.cmd'];

/**
 * The file a command name runs, found the way a Windows shell finds it: each PATH folder, each
 * runnable extension. Node alone only finds .exe files, and npm installs `claude`, `codex` and
 * `npm` itself as .cmd files.
 */
export function findCommand(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const bases = /[\\/]/.test(name)
    ? [name]
    : pathDirs(env, platform).map((dir) => path.join(dir, name));
  for (const base of bases) {
    const names =
      platform !== 'win32' || RUNNABLE.includes(path.extname(base).toLowerCase())
        ? [base]
        : RUNNABLE.map((extension) => base + extension);
    const found = names.find(isFile);
    if (found) return found;
  }
  return null;
}

// The characters cmd.exe acts on. A caret in front makes each one ordinary.
const SPECIAL = /([()\][%!^"`<>&|;, *?])/g;
const escape = (text: string) => text.replace(SPECIAL, '^$1');

/**
 * One argument for a .cmd file, quoted for the program that finally receives it. cmd.exe reads
 * the line itself, and again where the file passes its arguments on with %*. An argument holding a
 * quote is escaped for both readings, or what follows the quote can run as a command. Any other is
 * escaped once, so a file that compares "%~1" sees what was typed.
 */
const batchArgument = (arg: string) => {
  const quoted = `"${arg.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`;
  return arg.includes('"') ? escape(escape(quoted)) : escape(quoted);
};

export interface Launch {
  file: string;
  args: string[];
  /** The arguments are already one finished command line: Node must not quote them again. */
  verbatim: boolean;
}

/**
 * How to start a command so its arguments arrive exactly as given; null when it is not there. A
 * command written as a path is looked for from `cwd`.
 */
export function launch(
  cmd: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd = process.cwd(),
): Launch | null {
  if (process.platform !== 'win32') return { file: cmd, args, verbatim: false };
  // The full path also stops Windows from taking a program of that name from the current folder.
  const file = findCommand(/[\\/]/.test(cmd) ? path.resolve(cwd, cmd) : cmd, env);
  if (!file) return null;
  if (!/\.(cmd|bat)$/i.test(file)) return { file, args, verbatim: false };
  // A .cmd file runs only through cmd.exe, which reads its command line as code.
  const line = [escape(file), ...args.map(batchArgument)].join(' ');
  return {
    file: process.env.ComSpec || 'cmd.exe',
    args: ['/d', '/s', '/c', `"${line}"`],
    verbatim: true,
  };
}

/** spawnSync that also runs .cmd files on Windows. */
export function runSync(
  cmd: string,
  args: string[],
  options: SpawnSyncOptionsWithStringEncoding,
): SpawnSyncReturns<string> {
  const cwd = typeof options.cwd === 'string' ? options.cwd : undefined;
  const plan = launch(cmd, args, options.env ?? process.env, cwd);
  if (!plan) {
    const error = Object.assign(new Error(`${cmd} was not found on PATH`), { code: 'ENOENT' });
    const stderr = error.message;
    return { pid: 0, output: [], stdout: '', stderr, status: null, signal: null, error };
  }
  return spawnSync(plan.file, plan.args, {
    ...options,
    windowsHide: true,
    windowsVerbatimArguments: plan.verbatim,
  });
}

/**
 * Stops a process and everything it started. Elsewhere the process must have been started
 * `detached`, which gives it a group of its own; Windows has no groups to signal.
 */
export function killTree(pid: number): void {
  if (process.platform !== 'win32') {
    process.kill(-pid, 'SIGKILL');
    return;
  }
  const taskkill = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
  spawnSync(taskkill, ['/pid', String(pid), '/t', '/f'], { windowsHide: true });
}

/** The program and arguments that open a file with the person's default app. */
export function openCommand(
  file: string,
  platform: NodeJS.Platform = process.platform,
): [string, string[]] {
  if (platform === 'win32') return ['explorer.exe', [file]];
  return [platform === 'darwin' ? 'open' : 'xdg-open', [file]];
}

/** Opens a file if the system can; a headless machine just does not. */
export function openFile(file: string): void {
  const [cmd, args] = openCommand(file);
  execFile(cmd, args, () => undefined).unref();
}
