import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ARMS, armModel, getArm } from './arms.ts';
import { renderReport } from './report.ts';
import { loadSpec, runReal } from './real.ts';
import { runOne } from './runner.ts';
import { createStatus } from './status.ts';
import { BENCH_ROOT, listTaskIds, loadTask } from './tasks.ts';
import { RUNS_ROOT } from './workspace.ts';
import type { RunResult } from './types.ts';

const RESULTS_DIR = path.join(BENCH_ROOT, 'results');
const NOOP_MAX = 25;
const REFERENCE_MIN = 90;

const HELP = `doyen-bench — measure coding-agent output on real web tasks

  npm run bench -- list
  npm run bench -- run [--tasks a,b] [--arms noop,reference] [--repeats 1]
                       [--model sonnet] [--timeout-min 20] [--keep] [--yes]
  npm run bench -- report <runId>
  npm run bench -- regrade <runId> [--tasks a,b] [--arms x,y]   (free: re-check kept work)
  npm run bench -- verify        (free: proves every task's checks tell good work from none)

Arms that launch Claude Code (plain, plain-haiku, user, harness) spend real usage,
capped per run by each task's maxBudgetUsd. They only start when --yes is passed.
--model sets the model for every arm that does not pin its own (plain-haiku does).`;

function list(): void {
  console.log('Tasks:');
  for (const id of listTaskIds()) {
    const t = loadTask(id);
    console.log(`  ${id.padEnd(16)} ${t.title}  [${t.checks.join(', ')}]  cap $${t.maxBudgetUsd}`);
  }
  console.log('\nArms:');
  for (const a of ARMS) console.log(`  ${a.id.padEnd(16)} ${a.description}`);
}

async function run(argv: string[]): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: {
      tasks: { type: 'string' },
      arms: { type: 'string', default: 'noop,reference' },
      repeats: { type: 'string', default: '1' },
      model: { type: 'string', default: 'sonnet' },
      'timeout-min': { type: 'string', default: '20' },
      keep: { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
    },
  });
  const tasks = (values.tasks ? values.tasks.split(',') : listTaskIds()).map(loadTask);
  const arms = values.arms.split(',').map(getArm);
  const repeats = Number(values.repeats);
  if (!Number.isInteger(repeats) || repeats < 1)
    throw new Error('--repeats must be a positive integer');

  const paid = arms.filter((a) => a.kind === 'claude');
  if (paid.length) {
    const worst = tasks.reduce((sum, t) => sum + t.maxBudgetUsd, 0) * paid.length * repeats;
    const models = [...new Set(paid.map((a) => armModel(a, values.model)))].join(', ');
    console.log(
      `${tasks.length * paid.length * repeats} agent runs on ${models}, spending at most $${worst.toFixed(2)}.`,
    );
    if (!values.yes) {
      console.log('Nothing started. Add --yes to run them.');
      return 2;
    }
  }

  const runId = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const results: RunResult[] = [];
  const outDir = path.join(RESULTS_DIR, runId);
  await mkdir(outDir, { recursive: true });
  const planned = tasks.length * arms.length * repeats;
  let stopped: string | null = null;
  const capUsd = tasks.reduce((sum, t) => sum + t.maxBudgetUsd, 0) * paid.length * repeats;
  const status = createStatus(runId, planned, capUsd);
  all: for (const task of tasks) {
    for (const arm of arms) {
      for (let repeat = 1; repeat <= repeats; repeat++) {
        console.log(`▸ ${task.id} / ${arm.id} #${repeat}`);
        status.update({ current: `${task.id} / ${arm.id} #${repeat}`, stage: 'preparing' });
        const result = await runOne(task, arm, repeat, {
          runId,
          model: values.model,
          timeoutMs: Number(values['timeout-min']) * 60_000,
          keepWorkspace: values.keep,
          log: (line) => {
            console.log(line);
            status.update({ stage: line.trim().replace(/…$/, '') });
          },
        });
        results.push(result);
        status.update({
          done: results.length,
          spentUsd: status.get().spentUsd + (result.agent.costUsd ?? 0),
        });
        console.log(
          result.invalid
            ? `  not measured — ${result.invalid}`
            : `  quality ${result.quality}${result.agent.costUsd ? `, $${result.agent.costUsd.toFixed(2)}` : ''}`,
        );
        // Written after every run so an interrupted benchmark keeps what it measured.
        await writeFile(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
        if (result.agent.limitReached) {
          // Every later agent would fail the same way and be graded on untouched starter code.
          stopped = result.invalid ?? 'usage limit reached';
          break all;
        }
      }
    }
  }
  status.update({ finished: true, stage: stopped ? 'stopped early' : 'finished' });
  const report = renderReport(runId, results);
  await writeFile(path.join(outDir, 'report.md'), report);
  console.log(`\n${report}`);
  console.log(`Summary: ${path.join(outDir, 'report.md')}`);
  console.log(`Artifacts (transcripts, screenshots, workspaces): ${path.join(RUNS_ROOT, runId)}`);
  if (stopped) {
    console.log(
      `\nStopped early: ${stopped}\n${planned - results.length} of ${planned} runs never started.`,
    );
    return 3;
  }
  return 0;
}

/** A benchmark is only evidence if its checks fail on no work and pass on good work. */
async function verify(): Promise<number> {
  const runId = `verify-${Date.now()}`;
  let bad = 0;
  for (const task of listTaskIds().map(loadTask)) {
    const scores: Record<string, number> = {};
    for (const armId of ['noop', 'reference']) {
      const result = await runOne(task, getArm(armId), 1, {
        runId,
        model: 'none',
        timeoutMs: 0,
        keepWorkspace: false,
        log: () => {},
      });
      scores[armId] = result.quality;
    }
    const ok = (scores.noop ?? 100) <= NOOP_MAX && (scores.reference ?? 0) >= REFERENCE_MIN;
    if (!ok) bad += 1;
    console.log(
      `${ok ? '✓' : '✗'} ${task.id.padEnd(18)} noop ${scores.noop}  reference ${scores.reference}`,
    );
  }
  console.log(
    bad
      ? `${bad} task(s) outside limits (noop ≤ ${NOOP_MAX}, reference ≥ ${REFERENCE_MIN}).`
      : `All tasks discriminate (noop ≤ ${NOOP_MAX}, reference ≥ ${REFERENCE_MIN}).`,
  );
  return bad ? 1 : 0;
}

async function report(runId: string | undefined): Promise<number> {
  if (!runId) throw new Error('Usage: report <runId>');
  const file = path.join(RESULTS_DIR, runId, 'results.json');
  const results = JSON.parse(await readFile(file, 'utf8')) as RunResult[];
  console.log(renderReport(runId, results));
  return 0;
}

/** Checks get fixed; this grades work that was already paid for against today's checks. Free. */
async function regrade(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { tasks: { type: 'string' }, arms: { type: 'string' } },
  });
  const runId = positionals[0];
  if (!runId) throw new Error('Usage: regrade <runId> [--tasks a,b] [--arms x,y]');
  const dir = path.join(RESULTS_DIR, runId);
  const old = JSON.parse(await readFile(path.join(dir, 'results.json'), 'utf8')) as RunResult[];
  const wanted = (list: string | undefined, id: string) => !list || list.split(',').includes(id);
  const regraded: RunResult[] = [];
  for (const was of old) {
    if (was.invalid || !wanted(values.tasks, was.task) || !wanted(values.arms, was.arm)) continue;
    const now = await runOne(loadTask(was.task), getArm(was.arm), was.repeat, {
      runId,
      model: was.model ?? 'none',
      timeoutMs: 0,
      keepWorkspace: false,
      log: () => {},
      regrade: { agent: was.agent },
    });
    regraded.push(now);
    console.log(`${was.task} / ${was.arm} #${was.repeat}: ${was.quality} → ${now.quality}`);
  }
  await writeFile(path.join(dir, 'regraded.json'), JSON.stringify(regraded, null, 2));
  return 0;
}

/** The same task on a real project, once per arm, then rebuilt and audited. Paid. */
async function real(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      arms: { type: 'string', default: 'plain,harness' },
      model: { type: 'string', default: 'sonnet' },
      'work-dir': { type: 'string' },
      yes: { type: 'boolean', default: false },
    },
  });
  if (!positionals[0]) {
    throw new Error('Usage: real <spec.json> [--arms plain,harness] [--work-dir dir] [--yes]');
  }
  const spec = loadSpec(path.resolve(positionals[0]));
  const arms = values.arms.split(',').filter(Boolean);
  arms.forEach(getArm);
  console.log(
    `${arms.length} agent runs on "${spec.name}", up to $${spec.budgetUsd} and ${spec.timeoutMin} min each, spending at most $${(spec.budgetUsd * arms.length).toFixed(2)}.`,
  );
  if (!values.yes) {
    console.log('Nothing started. Add --yes to run them.');
    return 0;
  }
  const workDir = path.resolve(values['work-dir'] ?? path.join(RUNS_ROOT, '..', 'real', spec.name));
  const result = await runReal(spec, arms, {
    workDir,
    model: values.model,
    log: (line) => console.log(`  ${line}`),
  });
  console.log(`\nSummary: ${path.join(result.dir, 'summary.md')}`);
  return 0;
}

const [command, ...rest] = process.argv.slice(2);
try {
  if (command === 'list') list();
  else if (command === 'run') process.exitCode = await run(rest);
  else if (command === 'verify') process.exitCode = await verify();
  else if (command === 'real') process.exitCode = await real(rest);
  else if (command === 'regrade') process.exitCode = await regrade(rest);
  else if (command === 'report') process.exitCode = await report(rest[0]);
  else console.log(HELP);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
