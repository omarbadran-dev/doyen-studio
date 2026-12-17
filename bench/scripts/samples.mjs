// Serves the sites that agents built in past benchmark runs, side by side, for human review.
//   node scripts/samples.mjs            → http://127.0.0.1:4300
// Picks the newest finished run per task and arm, rebuilds it if needed, and gives each
// its own port so nothing shares storage or routes with anything else.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { escapeHtml, page } from '../../plugin/check/theme.ts';

const HOME = process.env.DOYEN_BENCH_HOME ?? path.join(os.homedir(), '.cache', 'doyen-bench');
const RUNS = path.join(HOME, 'runs');
const DEPS = path.join(HOME, 'samples-deps');
const FIXTURES = path.resolve(import.meta.dirname, '..', 'fixtures');
const INDEX_PORT = Number(process.env.PORT ?? 4300);
const SKIP_ARMS = new Set(['noop']);

const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const depsOf = (file) => {
  const pkg = json(file);
  return JSON.stringify({ ...pkg.dependencies, ...pkg.devDependencies });
};

/** Newest finished, valid sample for every task + arm. */
function findSamples() {
  const best = new Map();
  for (const run of readdirSync(RUNS)) {
    if (run.startsWith('verify-')) continue;
    for (const name of readdirSync(path.join(RUNS, run))) {
      const [task, arm] = name.split('__');
      const dir = path.join(RUNS, run, name);
      const resultFile = path.join(dir, 'artifacts', 'result.json');
      if (!arm || SKIP_ARMS.has(arm) || !existsSync(resultFile)) continue;
      const result = json(resultFile);
      if (result.invalid || (result.agent.ran && !result.agent.ok) || !result.build.buildOk)
        continue;
      const mtime = statSync(resultFile).mtimeMs;
      const key = `${task}\u0000${arm}`;
      if (!best.has(key) || best.get(key).mtime < mtime) {
        best.set(key, { task, arm, run, ws: path.join(dir, 'ws'), result, mtime });
      }
    }
  }
  return [...best.values()].sort(
    (a, b) => a.task.localeCompare(b.task) || a.arm.localeCompare(b.arm),
  );
}

/** One shared install for every sample that kept the starter's dependencies. */
function sharedModules() {
  const modules = path.join(DEPS, 'node_modules');
  if (!existsSync(modules)) {
    mkdirSync(DEPS, { recursive: true });
    for (const f of ['package.json', 'package-lock.json']) {
      cpSync(path.join(FIXTURES, 'clinic-admin', f), path.join(DEPS, f));
    }
    console.log('Installing shared dependencies once…');
    execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: DEPS, stdio: 'ignore' });
  }
  return modules;
}

function ensureBuilt(sample) {
  if (existsSync(path.join(sample.ws, 'dist', 'index.html'))) return;
  if (!existsSync(path.join(sample.ws, 'node_modules'))) {
    const shared = sharedModules();
    const same =
      depsOf(path.join(sample.ws, 'package.json')) === depsOf(path.join(DEPS, 'package.json'));
    if (same) symlinkSync(shared, path.join(sample.ws, 'node_modules'), 'dir');
    else
      execFileSync('npm', ['install', '--no-audit', '--no-fund'], {
        cwd: sample.ws,
        stdio: 'ignore',
      });
  }
  execFileSync('npx', ['vite', 'build'], { cwd: sample.ws, stdio: 'ignore' });
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function serveStatic(root, port) {
  http
    .createServer((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
      const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = path.join(root, path.normalize(urlPath));
      if (!file.startsWith(root)) return res.writeHead(403).end();
      if (!existsSync(file) || statSync(file).isDirectory()) file = path.join(root, 'index.html');
      res.writeHead(200, {
        'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      });
      res.end(readFileSync(file));
    })
    .listen(port, '127.0.0.1');
}

const ARM_TONE = {
  plain: '#0f766e',
  'plain-haiku': '#b45309',
  user: '#6d28d9',
  reference: '#1d4ed8',
  harness: '#be351c',
};

export function indexPage(samples) {
  const tasks = [...new Set(samples.map((s) => s.task))];
  const sections = tasks
    .map((task) => {
      const cards = samples
        .filter((s) => s.task === task)
        .map((s) => {
          const r = s.result;
          const failed = (r.journey?.steps ?? []).filter((x) => !x.pass).map((x) => x.name);
          const cost = r.agent.costUsd ? `$${r.agent.costUsd.toFixed(2)}` : 'free';
          const serious = r.a11y ? r.a11y.critical + r.a11y.serious : null;
          const tone = r.quality >= 100 ? 'ok' : r.quality >= 90 ? 'note' : 'problem';
          return `<article style="--arm:${ARM_TONE[s.arm] ?? '#7b8794'}">
  <div class="arm"><b>${escapeHtml(s.arm)}</b><span class="badge ${tone}">quality ${r.quality}</span></div>
  <p class="meta">${cost}${serious === null ? '' : ` · ${serious} serious accessibility issue${serious === 1 ? '' : 's'}`} · <a href="http://127.0.0.1:${s.port}/" target="_blank" rel="noopener">open on its own ↗</a></p>
  ${failed.length ? `<p class="failed">Missed: ${escapeHtml(failed.join('; '))}</p>` : ''}
  <iframe src="http://127.0.0.1:${s.port}/" title="${escapeHtml(task)} by ${escapeHtml(s.arm)}" loading="lazy"></iframe>
</article>`;
        })
        .join('\n');
      return `<section class="card"><div class="card-head"><h2>${escapeHtml(task)}</h2><span class="meta">${samples.filter((s) => s.task === task).length} builds</span></div><div class="row">${cards}</div></section>`;
    })
    .join('\n');
  return page({
    title: 'Benchmark samples',
    css: `.row { display: flex; gap: 16px; overflow-x: auto; padding-bottom: 8px; align-items: flex-start; scroll-snap-type: x proximity; }
article { flex: 0 0 auto; width: min(392px, calc(100vw - 64px)); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; background: var(--surface); scroll-snap-align: start; border-top: 4px solid var(--arm); }
.arm { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 14px 0; }
article .meta { margin: 2px 14px 10px; }
.failed { margin: 0; padding: 8px 14px; background: var(--problem-soft); color: var(--problem); font-size: 13px; }
iframe { display: block; width: 100%; height: 720px; border: 0; border-top: 1px solid var(--line); background: #fff; }`,
    body: `<div class="hero"><p class="eyebrow">Benchmark · ${samples.length} builds</p><h1>What each setup built</h1>
<p class="lede">Each frame is a real build at phone width, served on its own port so nothing is shared between them. Scores come from the automated checks; taste is yours to judge.</p></div>
${sections || '<section class="card"><p class="empty">No finished runs to show. Run the benchmark with --keep first.</p></section>'}`,
  });
}

if (import.meta.main) {
  const samples = findSamples();
  let port = INDEX_PORT;
  for (const sample of samples) {
    try {
      ensureBuilt(sample);
      sample.port = ++port;
      serveStatic(path.join(sample.ws, 'dist'), sample.port);
      console.log(
        `:${sample.port}  ${sample.task.padEnd(18)} ${sample.arm.padEnd(12)} quality ${sample.result.quality}`,
      );
    } catch (error) {
      console.log(`skip   ${sample.task} / ${sample.arm}: ${String(error.message).split('\n')[0]}`);
    }
  }
  const ready = samples.filter((s) => s.port);
  http
    .createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexPage(ready));
    })
    .listen(INDEX_PORT, '127.0.0.1', () => {
      console.log(`\nComparison page: http://127.0.0.1:${INDEX_PORT}  (Ctrl-C to stop)`);
    });
}
