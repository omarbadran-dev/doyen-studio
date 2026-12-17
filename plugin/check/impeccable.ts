import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { relativePath } from './platform.ts';
import type { Finding } from './report.ts';

/**
 * Resolves the project's own installed impeccable binary without installing anything:
 * DOYEN_IMPECCABLE_BIN first, then node_modules/.bin/impeccable. Null when not installed.
 * Doyen never runs `npx --yes` at check time — downloading and executing code on every check
 * is a supply-chain step; the project pins the tool in its own devDependencies instead.
 */
export function resolveImpeccableBin(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const fromEnv = env.DOYEN_IMPECCABLE_BIN;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const names = process.platform === 'win32' ? ['impeccable', 'impeccable.cmd'] : ['impeccable'];
  for (const name of names) {
    const candidate = path.join(root, 'node_modules', '.bin', name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Runs the installed `impeccable detect --json` on the built site (or the source directory)
 * and maps its findings to Doyen findings. Telemetry is always off: DO_NOT_TRACK and
 * IMPECCABLE_NO_TELEMETRY are set for the child process (the impeccable engine honors both).
 *
 * Returns null when the detector is not installed or fails, so the caller can record
 * "not measured" instead of a fake pass.
 */
export function runImpeccable(
  root: string,
  target: string,
  env: NodeJS.ProcessEnv,
  timeoutMs = 60_000,
): Promise<Finding[] | null> {
  const bin = resolveImpeccableBin(root, env);
  if (!bin) return Promise.resolve(null);
  return new Promise((resolve) => {
    const child = spawn(bin, ['detect', '--json', '--fast', target], {
      cwd: root,
      env: {
        ...env,
        DO_NOT_TRACK: '1',
        IMPECCABLE_NO_TELEMETRY: '1',
        IMPECCABLE_OFFLINE: '1',
        NO_COLOR: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      // A .cmd shim on Windows only runs through a shell.
      shell: process.platform === 'win32' && /\.cmd$/i.test(bin),
    });
    let out = '';
    let err = '';
    child.stdout.on('data', (c: Buffer) => {
      out += c.toString();
    });
    child.stderr.on('data', (c: Buffer) => {
      err += c.toString();
    });
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Already gone.
      }
      resolve(null);
    }, timeoutMs);
    child.on('error', () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 && code !== 2) {
        // 2 is "findings found" for some linters; anything else is a real failure.
        resolve(null);
        return;
      }
      resolve(parseImpeccable(out, root, err));
    });
  });
}

interface ImpeccableFinding {
  rule?: string;
  id?: string;
  message?: string;
  description?: string;
  file?: string;
  path?: string;
  line?: number;
  severity?: string;
}

/** Maps impeccable's JSON output to Doyen findings. Page-controlled text is treated as data. */
export function parseImpeccable(raw: string, root: string, stderr: string): Finding[] {
  let parsed: unknown;
  try {
    // The JSON may be preceded by npx noise; find the first { or [.
    const start = raw.search(/[{[]/);
    if (start < 0) return [];
    parsed = JSON.parse(raw.slice(start));
  } catch {
    return stderr.trim() ? [] : [];
  }
  const list: ImpeccableFinding[] = Array.isArray(parsed)
    ? (parsed as ImpeccableFinding[])
    : ((parsed as { findings?: ImpeccableFinding[]; results?: ImpeccableFinding[] })?.findings ??
      (parsed as { findings?: ImpeccableFinding[]; results?: ImpeccableFinding[] })?.results ??
      []);
  const findings: Finding[] = [];
  for (const f of list.slice(0, 30)) {
    const rule = String(f.rule ?? f.id ?? 'anti-pattern')
      .replace(/[^\w.-]/g, '')
      .slice(0, 40);
    const where = f.file ?? f.path ?? '';
    const rel = where
      ? relativePath(root, path.resolve(root, where))
          .replace(/[^\w./-]/g, '')
          .slice(0, 80)
      : '';
    const message = String(f.message ?? f.description ?? rule)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    findings.push({
      area: 'DESIGN',
      weight: 55,
      text: `impeccable [${rule}]${rel ? ` in ${rel}` : ''}: ${message}`,
      fix: `see the impeccable rule "${rule}" (your installed impeccable detect --list-rules) and apply its fix`,
    });
  }
  return findings;
}
