import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { relativePath } from './platform.ts';
import { git, isRepo } from './project.ts';
import type { Finding } from './report.ts';

// .env.example, and also .env.production.example and the like: placeholders, not secrets.
const EXAMPLE = /^\.env(\.[\w-]+)*\.(example|sample|template)$/;
const ENV_FILE = /^\.env(\.[A-Za-z0-9_.-]+)?$/;
const SAFE_NAME = /^[A-Z][A-Z0-9_]{0,48}$/;
const CLIENT_PREFIX = /^(VITE_|NEXT_PUBLIC_|PUBLIC_|REACT_APP_)/;
const LOOKS_SECRET = /(SECRET|TOKEN|PASSWORD|PRIVATE|API_?KEY)/;

/** `NAME=value` pairs. Values stay in memory and are never returned in a message. */
export function parseEnv(text: string): Map<string, string> {
  const pairs = new Map<string, string>();
  // A .env saved on Windows ends each line with \r\n; a stray \r would hide every value.
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const value = (match[2] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2');
    pairs.set(match[1] ?? '', value);
  }
  return pairs;
}

export interface EnvFacts {
  /** Real env files (not the example), by name. */
  files: string[];
  values: Map<string, string>;
}

export function envFacts(root: string): EnvFacts {
  const files = readdirSync(root).filter((name) => ENV_FILE.test(name) && !EXAMPLE.test(name));
  const values = new Map<string, string>();
  for (const file of files) {
    try {
      for (const [name, value] of parseEnv(readFileSync(path.join(root, file), 'utf8'))) {
        values.set(name, value);
      }
    } catch {
      // Unreadable: treated as empty.
    }
  }
  return { files, values };
}

const safe = (names: string[]) => names.filter((name) => SAFE_NAME.test(name)).slice(0, 6);

/** Checks that read files only. Nothing from the project is executed. */
export function staticChecks(root: string): Finding[] {
  const findings: Finding[] = [];
  const env = envFacts(root);
  const repo = isRepo(root);

  if (repo) {
    const tracked = git(root, ['ls-files', '-z', '--', '.env', '.env.*'])
      .split('\0')
      .filter((file) => file && !EXAMPLE.test(file));
    if (tracked.length) {
      findings.push({
        area: 'SECRET',
        weight: 200,
        text: `${tracked.length} env file${tracked.length > 1 ? 's are' : ' is'} tracked by git (${tracked.slice(0, 3).join(', ')})`,
        fix: 'git rm --cached the file, add .env* to .gitignore, and rotate any key it held',
      });
    }
  }

  const unignored = env.files.filter((file) =>
    repo
      ? git(root, ['check-ignore', '--no-index', '--', file]).trim() === ''
      : !ignoredByFile(root, file),
  );
  if (unignored.length) {
    findings.push({
      area: 'SECRET',
      weight: 190,
      text: `${unignored.join(', ')} ${unignored.length > 1 ? 'are' : 'is'} not ignored by .gitignore`,
      fix: 'add ".env" and ".env.*" to .gitignore, then "!.env.example" so the example stays committed',
    });
  }

  if (env.files.length) {
    const examplePath = path.join(root, '.env.example');
    if (!existsSync(examplePath)) {
      findings.push({
        area: 'SECRET',
        weight: 120,
        text: `no .env.example lists the variables this project needs (${safe([...env.values.keys()]).join(', ') || 'none readable'})`,
        fix: 'add .env.example with every variable name and a placeholder value, never the real one',
      });
    } else {
      const example = parseEnv(readFileSync(examplePath, 'utf8'));
      const missing = safe([...env.values.keys()].filter((name) => !example.has(name)));
      if (missing.length) {
        findings.push({
          area: 'SECRET',
          weight: 110,
          text: `.env.example does not list ${missing.join(', ')}`,
          fix: 'add each name to .env.example with a placeholder value',
        });
      }
      const real = safe(
        [...example]
          .filter(([name, value]) => value.length >= 8 && env.values.get(name) === value)
          .map(([name]) => name),
      );
      if (real.length) {
        findings.push({
          area: 'SECRET',
          weight: 210,
          text: `.env.example holds the real value of ${real.join(', ')}`,
          fix: 'replace it with a placeholder and rotate the key if this file was ever committed',
        });
      }
    }
  }

  const exposed = safe(
    [...env.values.keys()].filter((name) => CLIENT_PREFIX.test(name) && LOOKS_SECRET.test(name)),
  );
  if (exposed.length) {
    findings.push({
      area: 'SECRET',
      weight: 180,
      text: `${exposed.join(', ')} look${exposed.length > 1 ? '' : 's'} secret but the prefix ships it to every browser`,
      fix: 'drop the public prefix and call the third-party API from a server route or serverless function',
    });
  }
  return findings;
}

function ignoredByFile(root: string, file: string): boolean {
  try {
    const rules = readFileSync(path.join(root, '.gitignore'), 'utf8')
      .split('\n')
      .map((l) => l.trim());
    return rules.some(
      (rule) =>
        rule === file ||
        rule === '.env*' ||
        (rule === '.env.*' && file !== '.env') ||
        rule === '*.env' ||
        (rule === '/.env' && file === '.env'),
    );
  } catch {
    return false;
  }
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, out);
    else if (info.size < 8 * 1024 * 1024) out.push(full);
  }
  return out;
}

const ASSET_ATTR = /(?:src|poster|srcset)\s*=\s*["']([^"']+)["']/gi;
const CSS_URL = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
const SKIP_DIRS_ASSETS = new Set(['node_modules', '.git']);

/**
 * The approved-assets manifest check ("nothing invented", as a program): every asset reference
 * in the built site — img/source src, srcset, poster, CSS url() — must be a file inside the site
 * or come from a host in `approved`. Anything else is reported. Bounded: it reads at most 400
 * files and 40 references per file.
 */
export function assetFindings(dir: string, approved: string[]): Finding[] {
  const hosts = new Set(approved);
  const unapproved = new Set<string>();
  const missing = new Set<string>();
  const refs = (text: string, isCss: boolean) => {
    const re = isCss ? CSS_URL : ASSET_ATTR;
    const out: string[] = [];
    for (const m of text.matchAll(re)) {
      const raw = (m[1] ?? '').trim();
      if (!raw) continue;
      // A data: URI is self-contained; it is never split on its commas.
      if (raw.startsWith('data:')) {
        out.push(raw);
      } else {
        // srcset lists candidates separated by commas; the others are single URLs.
        for (const part of raw.split(',')) {
          const url = part.trim().split(/\s+/)[0] ?? '';
          if (url) out.push(url);
        }
      }
      if (out.length > 40) break;
    }
    return out.slice(0, 40);
  };
  let files = 0;
  const scan = (d: string, depth: number) => {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIP_DIRS_ASSETS.has(name) || name.startsWith('.')) continue;
      const full = path.join(d, name);
      let isDir: boolean;
      try {
        isDir = statSync(full).isDirectory();
      } catch {
        continue;
      }
      if (isDir) {
        if (depth < 8) scan(full, depth + 1);
        continue;
      }
      const isCss = name.endsWith('.css');
      if (!isCss && !name.endsWith('.html')) continue;
      if (++files > 400) return;
      let text: string;
      try {
        text = readFileSync(full, 'utf8');
      } catch {
        continue;
      }
      for (const url of refs(text, isCss)) {
        if (url.startsWith('data:')) continue;
        let parsed: URL;
        try {
          parsed = new URL(url, 'https://site.invalid/');
        } catch {
          continue;
        }
        if (parsed.host === 'site.invalid') {
          // A same-site reference: the file must exist in the built site.
          const rel = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
          if (rel && !existsSync(path.join(dir, rel)) && !missing.has(rel)) {
            missing.add(rel);
          }
        } else if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          if (!hosts.has(parsed.host)) {
            unapproved.add(
              `${parsed.host}${parsed.pathname.length > 1 ? parsed.pathname.slice(0, 40) : ''}`,
            );
          }
        }
      }
    }
  };
  scan(dir, 0);
  const findings: Finding[] = [];
  if (unapproved.size) {
    findings.push({
      area: 'PAGE',
      weight: 90,
      text: `assets load from origins not in approvedAssets: ${[...unapproved].slice(0, 5).join(', ')}`,
      fix: 'add the host to "approvedAssets" in .doyen/project.json if it is genuinely approved, otherwise replace the asset with one the project owns',
    });
  }
  if (missing.size) {
    findings.push({
      area: 'PAGE',
      weight: 85,
      text: `assets referenced but not in the built site: ${[...missing].slice(0, 5).join(', ')}`,
      fix: 'copy the file into the build output (or fix the reference); a shipped page must not 404 its own images',
    });
  }
  return findings;
}

/** Any env value that reached the build output is public. Reported by name; the value is never printed. */
export function bundleScan(root: string, outDir: string): Finding[] {
  const secrets = [...envFacts(root).values].filter(([, value]) => value.length >= 12);
  if (!secrets.length) return [];
  const leaked = new Map<string, string>();
  for (const file of walk(outDir)) {
    if (!/\.(js|mjs|css|html|json|map|txt)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const [name, value] of secrets) {
      if (!leaked.has(name) && text.includes(value)) leaked.set(name, relativePath(root, file));
    }
  }
  return [...leaked]
    .filter(([name]) => SAFE_NAME.test(name))
    .map(([name, file]) => ({
      area: 'SECRET' as const,
      weight: 300,
      text: `the value of ${name} is inside the built site (${file.replace(/[^\w./-]/g, '').slice(0, 80)}), so every visitor can read it`,
      fix: 'move the call that needs it to a server route or serverless function, then rotate the key',
    }));
}
