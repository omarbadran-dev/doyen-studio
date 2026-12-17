import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runAudit } from '../../plugin/check/audit.ts';
import { auditCounts, writeAuditHtml } from '../../plugin/check/audit-report.ts';
import { loadConfig, type ProjectConfig } from '../../plugin/check/config.ts';
import { runClaude } from './agent.ts';
import { armModel, getArm } from './arms.ts';
import type { AgentResult, Arm } from './types.ts';

/**
 * The same task on a real project, once per arm, each on its own copy: then every result is
 * rebuilt and audited with the same settings. This is how the harness meets real work rather
 * than benchmark fixtures. Paid, like any agent run.
 */
export interface RealSpec {
  name: string;
  /** The project to copy. It is cloned with git, so only committed files travel; it is never changed. */
  source: string;
  /** Prompt text, or a file next to the spec. */
  prompt: string;
  /** Commands that prepare the base copy once, as argument lists: install, first build. */
  setup: string[][];
  /** Rebuilds a copy after the agent has worked. */
  build: string[];
  /** Built site inside the project, e.g. "apps/web/out". */
  siteDir: string;
  pages: string[];
  /** Files the setup generates that git should not show as changes (written to .git/info/exclude). */
  generated?: string[];
  /** What a person would put in .doyen/project.json when installing Doyen in this project. */
  doyen?: Record<string, unknown>;
  extraTools?: string[];
  budgetUsd: number;
  timeoutMin: number;
}

export interface ArmOutcome {
  arm: string;
  model: string;
  agent: AgentResult;
  build: { ok: boolean; tail: string };
  diff: string;
  problems: number;
  notes: number;
  findings: string[];
  report: string | null;
  finalText: string | null;
}

const run = (cmd: string, args: string[], cwd: string, timeoutMs: number, env = process.env) => {
  const out = spawnSync(cmd, args, {
    cwd,
    env,
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 64 * 1024 * 1024,
  });
  const tail = `${out.stdout ?? ''}${out.stderr ?? ''}`.trim().split('\n').slice(-12).join('\n');
  return { ok: out.status === 0, tail };
};

const git = (cwd: string, args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

export function loadSpec(file: string): RealSpec {
  const spec = JSON.parse(readFileSync(file, 'utf8')) as RealSpec;
  const promptFile = path.resolve(path.dirname(file), spec.prompt);
  if (existsSync(promptFile)) spec.prompt = readFileSync(promptFile, 'utf8').trim();
  return spec;
}

/** One prepared copy (cloned, installed, built once); arms start from copies of it. */
function prepareBase(spec: RealSpec, workDir: string, log: (l: string) => void): string {
  const base = path.join(workDir, 'base');
  if (existsSync(path.join(base, '.doyen-base-ready'))) return base;
  mkdirSync(workDir, { recursive: true });
  if (!existsSync(base)) {
    log(`cloning ${spec.source}`);
    execFileSync('git', ['clone', '-q', '--no-hardlinks', spec.source, base]);
  }
  for (const argv of spec.setup) {
    log(`setup: ${argv.join(' ')}`);
    const result = run(argv[0]!, argv.slice(1), base, 60 * 60_000);
    if (!result.ok) throw new Error(`setup failed: ${argv.join(' ')}\n${result.tail}`);
  }
  if (spec.generated?.length) {
    appendFileSync(path.join(base, '.git', 'info', 'exclude'), `\n${spec.generated.join('\n')}\n`);
  }
  writeFileSync(path.join(base, '.doyen-base-ready'), new Date().toISOString());
  appendFileSync(path.join(base, '.git', 'info', 'exclude'), '\n.doyen-base-ready\n');
  return base;
}

export async function auditCopy(
  dir: string,
  spec: RealSpec,
  outDir: string,
  log: (l: string) => void,
): Promise<{ problems: number; notes: number; findings: string[]; report: string | null }> {
  const { config } = loadConfig(dir);
  const auditConfig: ProjectConfig = { ...config, pages: spec.pages };
  const result = await runAudit({
    root: dir,
    config: auditConfig,
    pages: spec.pages,
    crawl: false,
    maxPages: spec.pages.length,
    deep: true,
    siteAsIs: path.join(dir, spec.siteDir),
    build: false,
    outDir,
    env: process.env,
    log,
  });
  const report = result.pages.length ? writeAuditHtml(result, outDir) : null;
  const all = [...result.findings, ...result.pages.flatMap((p) => p.findings)];
  return {
    ...auditCounts(result),
    findings: all.map((f) => `${f.advisory ? 'note' : f.area.toLowerCase()}: ${f.text}`),
    report,
  };
}

export async function runReal(
  spec: RealSpec,
  armIds: string[],
  options: { workDir: string; model: string; log: (l: string) => void },
): Promise<{
  baseline: Awaited<ReturnType<typeof auditCopy>>;
  outcomes: ArmOutcome[];
  dir: string;
}> {
  const { log } = options;
  const base = prepareBase(spec, options.workDir, log);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dir = path.join(options.workDir, stamp);
  mkdirSync(dir, { recursive: true });

  log('auditing the project as it is');
  const baseline = await auditCopy(base, spec, path.join(dir, 'baseline-audit'), log);
  const outcomes: ArmOutcome[] = [];
  for (const id of armIds) {
    const arm: Arm = getArm(id);
    const ws = path.join(dir, id);
    log(`${id}: copying the prepared project`);
    execFileSync('cp', ['-a', base, ws]);
    if (id.startsWith('harness') && spec.doyen) {
      mkdirSync(path.join(ws, '.doyen'), { recursive: true });
      writeFileSync(
        path.join(ws, '.doyen', 'project.json'),
        `${JSON.stringify(spec.doyen, null, 2)}\n`,
      );
      appendFileSync(path.join(ws, '.git', 'info', 'exclude'), '\n.doyen/\n');
    }
    const artifacts = path.join(dir, `${id}-artifacts`);
    mkdirSync(artifacts, { recursive: true });
    const model = armModel(arm, options.model);
    log(`${id}: agent working (${model}, cap $${spec.budgetUsd}, up to ${spec.timeoutMin} min)`);
    const agent = await runClaude({
      arm,
      prompt: spec.prompt,
      workspace: ws,
      artifactsDir: artifacts,
      model,
      maxBudgetUsd: spec.budgetUsd,
      timeoutMs: spec.timeoutMin * 60_000,
      extraTools: spec.extraTools,
    });
    log(`${id}: rebuilding`);
    const build = run(spec.build[0]!, spec.build.slice(1), ws, 30 * 60_000);
    const diff = git(ws, ['diff', '--stat', 'HEAD']).trim().split('\n').slice(-30).join('\n');
    const fullDiff = git(ws, ['diff', 'HEAD']);
    if (fullDiff) writeFileSync(path.join(artifacts, 'changes.diff'), fullDiff);
    log(`${id}: auditing`);
    const audit = build.ok
      ? await auditCopy(ws, spec, path.join(artifacts, 'audit'), log)
      : {
          problems: -1,
          notes: 0,
          findings: ['the build failed after the agent finished'],
          report: null,
        };
    const outcome: ArmOutcome = {
      arm: id,
      model,
      agent,
      build,
      diff,
      ...audit,
      finalText: agent.finalText,
    };
    writeFileSync(path.join(artifacts, 'outcome.json'), JSON.stringify(outcome, null, 2));
    outcomes.push(outcome);
    if (agent.limitReached) {
      log('usage limit reached; later arms were not run');
      break;
    }
  }
  writeFileSync(path.join(dir, 'summary.md'), renderSummary(spec, baseline, outcomes));
  return { baseline, outcomes, dir };
}

export function renderSummary(
  spec: RealSpec,
  baseline: Awaited<ReturnType<typeof auditCopy>>,
  outcomes: ArmOutcome[],
): string {
  const rows = outcomes.map(
    (o) =>
      `| ${o.arm} | ${o.model} | ${o.agent.costUsd?.toFixed(2) ?? '–'} | ${o.agent.turns ?? '–'} | ${o.agent.durationMs ? Math.round(o.agent.durationMs / 60000) : '–'} min | ${o.build.ok ? 'yes' : 'no'} | ${o.problems} | ${o.notes} |`,
  );
  const lines = [
    `# Real project: ${spec.name}`,
    '',
    `Pages audited: ${spec.pages.join(', ')}. Same audit settings for every copy.`,
    '',
    '| Copy | Model | Cost $ | Turns | Agent time | Builds | Problems | Notes |',
    '| --- | --- | ---: | ---: | ---: | --- | ---: | ---: |',
    `| as it was | – | – | – | – | yes | ${baseline.problems} | ${baseline.notes} |`,
    ...rows,
    '',
    '## Before',
    '',
    ...baseline.findings.map((f) => `- ${f}`),
  ];
  for (const o of outcomes) {
    lines.push(
      '',
      `## ${o.arm}`,
      '',
      '### Changed',
      '',
      '```',
      o.diff || '(nothing)',
      '```',
      '',
      '### Audit',
      '',
    );
    lines.push(...(o.findings.length ? o.findings.map((f) => `- ${f}`) : ['- no findings']));
    lines.push(
      '',
      '### What the agent said at the end',
      '',
      o.finalText ? o.finalText.slice(0, 4000) : '(nothing)',
    );
  }
  return `${lines.join('\n')}\n`;
}
