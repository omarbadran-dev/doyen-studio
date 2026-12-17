import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser } from 'playwright';
import { EMPTY_AGENT, runClaude } from './agent.ts';
import { armModel } from './arms.ts';
import { build, freePort, install, startPreview } from './checks/build.ts';
import { runA11y } from './checks/a11y.ts';
import { runJourney } from './checks/journey.ts';
import { runLighthouse } from './checks/lighthouse.ts';
import { runMobile } from './checks/mobile.ts';
import { quality } from './score.ts';
import {
  RUNS_ROOT,
  applyReference,
  createWorkspace,
  diffStats,
  existingWorkspace,
  pruneWorkspace,
} from './workspace.ts';
import type { AgentResult, Arm, RunResult, TaskDef } from './types.ts';

export interface RunOptions {
  runId: string;
  model: string;
  timeoutMs: number;
  keepWorkspace: boolean;
  log: (message: string) => void;
  /** Grade the workspace an earlier run left behind instead of producing a new one. */
  regrade?: { agent: AgentResult };
}

const message = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).split('\n')[0]?.slice(0, 300) ?? '';

export async function runOne(
  task: TaskDef,
  arm: Arm,
  repeat: number,
  opts: RunOptions,
): Promise<RunResult> {
  const ws = opts.regrade
    ? existingWorkspace(opts.runId, task, arm.id, repeat)
    : await createWorkspace(opts.runId, task, arm.id, repeat);
  let agent: AgentResult = opts.regrade?.agent ?? EMPTY_AGENT;
  const model = armModel(arm, opts.model);

  if (opts.regrade) {
    // Kept workspaces have no node_modules; the agent's own lockfile decides what comes back.
    await install(ws.dir);
  } else if (arm.kind === 'reference') {
    await applyReference(task, ws);
  } else if (arm.kind === 'claude') {
    // Dependencies are installed first so the agent can build and test, as a developer would.
    await install(ws.dir);
    opts.log(`  agent working (${model}, cap $${task.maxBudgetUsd})…`);
    agent = await runClaude({
      arm,
      prompt: task.prompt,
      workspace: ws.dir,
      artifactsDir: ws.artifactsDir,
      model,
      maxBudgetUsd: task.maxBudgetUsd,
      timeoutMs: opts.timeoutMs,
    });
  }

  const diff = await diffStats(ws);
  if (agent.limitReached) {
    // The agent was cut off, so grading the workspace would score unfinished work as its result.
    const cutOff: RunResult = {
      runId: opts.runId,
      task: task.id,
      arm: arm.id,
      repeat,
      model: agent.init?.model ?? model,
      agent,
      build: { installOk: true, buildOk: false, log: 'Not built: the run was not measured.' },
      checkErrors: {},
      diff,
      quality: 0,
      invalid: agent.error ?? 'usage limit reached',
      artifactsDir: path.relative(RUNS_ROOT, ws.artifactsDir),
    };
    await writeFile(path.join(ws.artifactsDir, 'result.json'), JSON.stringify(cutOff, null, 2));
    if (!opts.keepWorkspace) await pruneWorkspace(ws);
    return cutOff;
  }
  opts.log('  building…');
  const built = await build(ws.dir);
  const result: RunResult = {
    runId: opts.runId,
    task: task.id,
    arm: arm.id,
    repeat,
    model: arm.kind === 'claude' ? (agent.init?.model ?? model) : null,
    agent,
    build: built,
    checkErrors: {},
    diff,
    quality: 0,
    // Relative to RUNS_ROOT, so committed summaries carry no machine-specific paths.
    artifactsDir: path.relative(RUNS_ROOT, ws.artifactsDir),
  };

  if (built.buildOk) {
    opts.log('  checking…');
    let browser: Browser | null = null;
    let preview: Awaited<ReturnType<typeof startPreview>> | null = null;
    try {
      preview = await startPreview(ws.dir);
      const debugPort = await freePort();
      browser = await chromium.launch({
        // Set DOYEN_BENCH_CHROME to use an installed Chrome/Chromium instead of Playwright's download.
        executablePath: process.env.DOYEN_BENCH_CHROME || undefined,
        args: [`--remote-debugging-port=${debugPort}`],
      });
      const url = preview.url;
      // Tasks about one page of a larger site point the page-level checks at that page.
      const target = new URL(task.path ?? '', url).href;
      // The reference arm has no agent, so its closing message is written down next to its solution.
      const answer =
        agent.finalText ??
        (arm.kind === 'reference'
          ? await readFile(path.join(task.dir, 'answer.md'), 'utf8').catch(() => '')
          : '');
      const guarded = async (name: string, fn: () => Promise<void>) => {
        if (!task.checks.includes(name as never)) return;
        try {
          await fn();
        } catch (error) {
          result.checkErrors[name] = message(error);
        }
      };
      await guarded('journey', async () => {
        const page = await browser!.newPage({ viewport: { width: 1280, height: 800 } });
        result.journey = await runJourney(task, page, url, ws.dir, answer);
        await page.close();
      });
      await guarded('a11y', async () => {
        const context = await browser!.newContext({ viewport: { width: 390, height: 844 } });
        result.a11y = await runA11y(await context.newPage(), target);
        await context.close();
      });
      await guarded('mobile', async () => {
        result.mobile = await runMobile(browser!, target, ws.artifactsDir);
      });
      await guarded('lighthouse', async () => {
        result.lighthouse = await runLighthouse(target, debugPort);
      });
    } catch (error) {
      result.checkErrors.setup = message(error);
    } finally {
      await browser?.close().catch(() => {});
      preview?.stop();
    }
  }

  // A requested check that crashed counts as failed, not as "not applicable".
  for (const check of task.checks) {
    if (!(check in result.checkErrors)) continue;
    if (check === 'journey') result.journey = { steps: [{ name: 'journey ran', pass: false }] };
    if (check === 'a11y')
      result.a11y = { critical: 5, serious: 0, moderate: 0, minor: 0, rules: [] };
    if (check === 'mobile')
      result.mobile = {
        viewportWidth: 360,
        horizontalOverflow: true,
        interactive: 0,
        smallTargets: 0,
      };
    if (check === 'lighthouse')
      result.lighthouse = { performance: 0, accessibility: 0, bestPractices: 0, seo: 0 };
  }
  if (built.buildOk && 'setup' in result.checkErrors) result.quality = 0;
  else result.quality = quality({ buildOk: built.buildOk, ...result });

  // A regrade is kept beside the original record, never over it.
  const record = opts.regrade ? 'result.regraded.json' : 'result.json';
  await writeFile(path.join(ws.artifactsDir, record), JSON.stringify(result, null, 2));
  if (!opts.keepWorkspace) await pruneWorkspace(ws);
  return result;
}
