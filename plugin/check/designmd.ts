import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Finding } from './report.ts';

/**
 * Lints a project's DESIGN.md with Google's open-source linter
 * (google-labs-code/design.md). Runs only when the project has a DESIGN.md; the check is
 * about that file, not about the site. Doyen never auto-installs the linter at check time
 * (that would be a supply-chain step): it runs the project's own installed binary, pinned
 * by DESIGN_MD_VERSION, and records "not measured" when it is absent.
 */
export const DESIGN_MD_VERSION = '0.5.0';

/**
 * Resolves the linter binary without installing anything: DOYEN_DESIGN_MD_BIN first, then
 * the project's node_modules/.bin (designmd / design.md). Null when not installed.
 */
export function resolveDesignMdBin(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const fromEnv = env.DOYEN_DESIGN_MD_BIN;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const binDir = path.join(root, 'node_modules', '.bin');
  const names = ['designmd', 'design.md'];
  if (process.platform === 'win32') names.push('designmd.cmd', 'design.md.cmd');
  for (const name of names) {
    const candidate = path.join(binDir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function findDesignMd(root: string): string | null {
  try {
    for (const name of readdirSync(root)) {
      if (/^design\.md$/i.test(name) && !name.startsWith('.')) {
        return path.join(root, name);
      }
    }
  } catch {
    // Unreadable root: no DESIGN.md to lint.
  }
  return null;
}

/**
 * Runs the project's installed linter and returns findings, or null when the linter is not
 * installed or fails — so the caller can record "not measured" instead of a fake pass.
 * No npx, no --yes: doyen does not download and run code at check time.
 */
export function runDesignMdLint(
  file: string,
  root: string,
  env: NodeJS.ProcessEnv,
  timeoutMs = 45_000,
): Promise<Finding[] | null> {
  const bin = resolveDesignMdBin(root, env);
  if (!bin) return Promise.resolve(null);
  return new Promise((resolve) => {
    const child = spawn(bin, ['lint', file, '--format', 'json'], {
      cwd: root,
      env: { ...env, DO_NOT_TRACK: '1', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      // A .cmd shim on Windows only runs through a shell.
      shell: process.platform === 'win32' && /\.cmd$/i.test(bin),
    });
    let out = '';
    child.stdout.on('data', (c: Buffer) => {
      out += c.toString();
    });
    child.stderr.on('data', () => {});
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
      // The linter exits 1 when it found errors; that output is still valid JSON findings.
      if (code !== 0 && code !== 1) {
        resolve(null);
        return;
      }
      resolve(parseDesignMd(out));
    });
  });
}

interface DesignMdFinding {
  rule?: string;
  id?: string;
  severity?: string;
  level?: string;
  message?: string;
  description?: string;
  path?: string;
  line?: number;
}

/** Maps the linter's JSON output to Doyen findings. Tool output is treated as data, never run. */
export function parseDesignMd(raw: string): Finding[] {
  let parsed: unknown;
  try {
    const start = raw.search(/[{[]/);
    if (start < 0) return [];
    parsed = JSON.parse(raw.slice(start));
  } catch {
    return [];
  }
  const list: DesignMdFinding[] = Array.isArray(parsed)
    ? (parsed as DesignMdFinding[])
    : ((parsed as { findings?: DesignMdFinding[]; errors?: DesignMdFinding[] })?.findings ??
      (parsed as { findings?: DesignMdFinding[]; errors?: DesignMdFinding[] })?.errors ??
      []);
  const findings: Finding[] = [];
  for (const f of list.slice(0, 30)) {
    const rule = String(f.rule ?? f.id ?? 'lint')
      .replace(/[^\w.-]/g, '')
      .slice(0, 40);
    const severity = String(f.severity ?? f.level ?? 'warning').toLowerCase();
    const message = String(f.message ?? f.description ?? rule)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    const where =
      f.path && f.line
        ? `${String(f.path)
            .replace(/[^\w./-]/g, '')
            .slice(0, 60)}:${f.line}`
        : '';
    findings.push({
      area: 'DESIGN',
      weight: severity === 'error' ? 90 : 60,
      advisory: severity === 'info',
      text: `DESIGN.md [${rule}]${where ? ` at ${where}` : ''}: ${message}`,
      fix: `fix the "${rule}" rule in DESIGN.md (the project's installed @google/design.md@${DESIGN_MD_VERSION} lint DESIGN.md lists the rules)`,
    });
  }
  return findings;
}

/** Lint findings when a DESIGN.md exists; null when there is nothing to lint. */
export async function designMdFindings(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<{ findings: Finding[] | null; file: string | null }> {
  const file = findDesignMd(root);
  if (!file) return { findings: null, file: null };
  const findings = await runDesignMdLint(file, root, env);
  return { findings, file };
}
