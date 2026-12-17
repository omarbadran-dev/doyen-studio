import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { checkPage } from './browser.ts';
import { Browser, findBrowser } from './cdp.ts';
import {
  buildScript,
  fingerprint,
  freshBuild,
  hasBuildConsent,
  stateDir,
  writeJson,
} from './project.ts';
import { killTree, launch } from './platform.ts';
import { exitCode, render, type CheckResult } from './report.ts';
import { SAFE_PATH, loadConfig } from './config.ts';
import { serve } from './serve.ts';
import { cssFindings } from './css.ts';
import { assetFindings, bundleScan, staticChecks } from './static.ts';
import { DESIGN_MD_VERSION, designMdFindings } from './designmd.ts';

export interface Options {
  root: string;
  staticOnly: boolean;
  paths: string[];
  env: NodeJS.ProcessEnv;
}

export function parseArgs(argv: string[], root: string, env: NodeJS.ProcessEnv): Options | string {
  const options: Options = { root, staticOnly: false, paths: ['/'], env };
  for (const arg of argv) {
    if (arg === '--static') options.staticOnly = true;
    else if (arg === '--json') continue;
    else if (arg.startsWith('--paths=')) {
      const paths = arg.slice(8).split(',').filter(Boolean);
      if (!paths.length || paths.length > 5 || !paths.every((p) => SAFE_PATH.test(p))) {
        return '--paths takes up to five same-site paths, e.g. --paths=/,/admin,/#/book';
      }
      options.paths = paths;
    } else return `unknown option ${arg.replace(/[^\w=-]/g, '').slice(0, 30)}`;
  }
  return options;
}

/** `npm run build` with an argv array and a time limit that stops everything the build started. */
export function buildProject(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<{ ok: boolean; tail: string }> {
  const { config } = loadConfig(root);
  const [cmd, ...args] = config.build ?? ['npm', 'run', 'build', '--silent'];
  const limitMs = config.buildTimeoutSec * 1000;
  const plan = launch(cmd!, args, env, root);
  if (!plan) return Promise.resolve({ ok: false, tail: `${cmd} was not found on PATH` });
  return new Promise((resolve) => {
    const child = spawn(plan.file, plan.args, {
      cwd: root,
      env,
      // A group of its own, so a timeout can stop all of it. Windows does that another way.
      detached: process.platform !== 'win32',
      windowsHide: true,
      windowsVerbatimArguments: plan.verbatim,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    const keep = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-4000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => {
      output += `\nbuild stopped after ${limitMs / 1000} s (raise buildTimeoutSec in .doyen/project.json)`;
      try {
        if (child.pid) killTree(child.pid);
      } catch {
        // Already gone.
      }
    }, limitMs);
    const done = (ok: boolean) => {
      clearTimeout(timer);
      // eslint-disable-next-line no-control-regex
      const plain = output.replace(/\u001b\[[0-9;]*m/g, '');
      resolve({ ok, tail: plain.trim().split('\n').slice(-8).join('\n').slice(-700) });
    };
    child.on('error', () => done(false));
    child.on('close', (code) => done(code === 0));
  });
}

export function outputDir(root: string, built: boolean): string | null {
  const { siteDir } = loadConfig(root).config;
  if (siteDir) return existsSync(path.join(siteDir, 'index.html')) ? siteDir : null;
  for (const dir of ['dist', 'build', 'out']) {
    if (built && existsSync(path.join(root, dir, 'index.html'))) return path.join(root, dir);
  }
  return !built && existsSync(path.join(root, 'index.html')) ? root : null;
}

export async function runCheck(options: Options): Promise<CheckResult> {
  const started = Date.now();
  const { root, env } = options;
  const result: CheckResult = {
    findings: staticChecks(root),
    notMeasured: [],
    build: 'none',
    pages: 0,
    seconds: 0,
    screenshots: [],
  };
  const finish = () => {
    result.seconds = Math.round((Date.now() - started) / 1000);
    return result;
  };
  // DESIGN.md lint (google-labs-code/design.md) runs even in --static mode: it reads a file.
  const designMd = await designMdFindings(root, env);
  if (designMd.file && designMd.findings === null) {
    result.notMeasured.push(
      `DESIGN.md lint (add @google/design.md@${DESIGN_MD_VERSION} as a devDependency — doyen runs the local binary and never auto-installs; or set DOYEN_DESIGN_MD_BIN)`,
    );
  } else if (designMd.findings) {
    result.findings.push(...designMd.findings);
  }
  if (options.staticOnly) {
    result.build = 'skipped';
    result.notMeasured.push('build, phone layout, accessibility (--static)');
    return finish();
  }

  const script = buildScript(root);
  if (script !== null && freshBuild(root)) {
    // The built site already reflects every change; rebuilding would only cost time.
    result.build = 'reused';
  } else if (script !== null) {
    if (!hasBuildConsent(root, env)) {
      result.build = 'skipped';
      result.notMeasured.push(
        'build, phone layout, accessibility — building runs this project’s own scripts and has not been approved (approve the doyen-check prompt, or set DOYEN_TRUST_BUILD=1)',
      );
      return finish();
    }
    if (!existsSync(path.join(root, 'node_modules'))) {
      result.build = 'skipped';
      result.notMeasured.push(
        'build, phone layout, accessibility — dependencies are not installed (doyen-check never installs)',
      );
      return finish();
    }
    const built = await buildProject(root, env);
    if (!built.ok) {
      result.build = 'failed';
      result.findings.push({
        area: 'BUILD',
        weight: 400,
        text: `the build failed:\n${built.tail}`,
        fix: 'fix the first error above; nothing else can be checked until the project builds',
      });
      result.notMeasured.push('phone layout, accessibility (the build failed)');
      return finish();
    }
    result.build = 'ok';
  }

  const dir = outputDir(root, script !== null);
  if (!dir) {
    result.notMeasured.push(
      'phone layout, accessibility — no index.html to serve (dist/, build/ or out/)',
    );
    return finish();
  }
  if (result.build === 'ok') result.findings.push(...bundleScan(root, dir));
  const config = loadConfig(root).config;
  result.findings.push(...cssFindings(dir, config.cssAccepted));
  result.findings.push(...assetFindings(dir, config.approvedAssets));

  const executable = findBrowser(env);
  if (!executable) {
    result.notMeasured.push(
      'phone layout, accessibility — no Chromium or Chrome found (set DOYEN_CHROME); nothing is downloaded',
    );
    return finish();
  }
  const shots = path.join(stateDir(root, env), 'screenshots');
  mkdirSync(shots, { recursive: true, mode: 0o700 });
  const served = await serve(dir);
  const browser = new Browser(executable);
  try {
    for (const pagePath of options.paths) {
      const checked = await checkPage(browser, served.origin + pagePath, pagePath, shots);
      result.findings.push(...checked.findings);
      result.screenshots.push(...checked.screenshots);
      result.pages += 1;
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : 'unknown error';
    result.notMeasured.push(
      `phone layout, accessibility — the browser check stopped (${String(reason).slice(0, 120)})`,
    );
  } finally {
    await browser.close();
    await served.close();
  }
  return finish();
}

/** The nearest folder at or above `start` with a package.json or index.html, not leaving the repository. */
export function webRoot(start: string): string | null {
  for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
    if (existsSync(path.join(dir, 'package.json')) || existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
    if (existsSync(path.join(dir, '.git')) || path.dirname(dir) === dir) return null;
  }
}

export async function main(argv: string[]): Promise<number> {
  // Agents often run it from src/ after editing there; checking the project saves a retry.
  const root = webRoot(process.cwd());
  if (!root) {
    console.log(
      'doyen-check: not a web project here (no package.json or index.html), nothing checked',
    );
    return 2;
  }
  const options = parseArgs(argv, root, process.env);
  if (typeof options === 'string') {
    console.log(`doyen-check: ${options}`);
    return 2;
  }
  const result = await runCheck(options);
  const text = render(result);
  const code = exitCode(result);
  // Stored with the state of the working tree so the stop gate can reuse it instead of re-running.
  if (!options.staticOnly) {
    writeJson(path.join(stateDir(root), 'last-check.json'), {
      fingerprint: fingerprint(root),
      paths: options.paths,
      code,
      text,
    });
  }
  console.log(argv.includes('--json') ? JSON.stringify({ code, ...result }) : text);
  return code;
}

// Run directly (the hooks' rewritten command does this) rather than imported.
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  process.exitCode = await main(process.argv.slice(2));
}
