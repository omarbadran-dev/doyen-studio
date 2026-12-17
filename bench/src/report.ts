import type { RunResult } from './types.ts';

interface Stat {
  mean: number;
  min: number;
  max: number;
}

function stat(values: (number | null | undefined)[]): Stat | null {
  const nums = values.filter((v): v is number => typeof v === 'number');
  if (nums.length === 0) return null;
  return {
    mean: nums.reduce((a, b) => a + b, 0) / nums.length,
    min: Math.min(...nums),
    max: Math.max(...nums),
  };
}

const fmt = (s: Stat | null, digits = 0, unit = ''): string =>
  s === null ? '–' : `${s.mean.toFixed(digits)}${unit}`;

const range = (s: Stat | null): string =>
  s === null
    ? '–'
    : s.min === s.max
      ? `${s.mean.toFixed(0)}`
      : `${s.mean.toFixed(0)} (${s.min}–${s.max})`;

function kTokens(s: Stat | null): string {
  return s === null ? '–' : `${(s.mean / 1000).toFixed(0)}k`;
}

export function groupKey(r: RunResult): string {
  return `${r.task}\u0000${r.arm}`;
}

export function renderReport(runId: string, all: RunResult[]): string {
  const results = all.filter((r) => !r.invalid);
  const notMeasured = all.filter((r) => r.invalid);
  const groups = new Map<string, RunResult[]>();
  for (const r of results) {
    const list = groups.get(groupKey(r)) ?? [];
    list.push(r);
    groups.set(groupKey(r), list);
  }

  const lines: string[] = [];
  lines.push(`# Benchmark run ${runId}`, '');
  lines.push(
    'Quality is 0–100 from the automated checks only; cost and effort are shown beside it, never mixed in.',
    'With fewer than 3 repeats per row, differences between arms are not reliable.',
    '',
  );
  lines.push(
    '| Task | Arm | Runs | Quality | Built | Journey | A11y serious+ | Phone | Lighthouse | Cost | Input tokens | Turns | Time | Lines ± |',
    '|---|---|---:|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|',
  );

  for (const runs of groups.values()) {
    const first = runs[0];
    if (!first) continue;
    const built = runs.filter((r) => r.build.buildOk).length;
    const journey = stat(
      runs.map((r) =>
        r.journey && r.journey.steps.length
          ? (r.journey.steps.filter((s) => s.pass).length / r.journey.steps.length) * 100
          : null,
      ),
    );
    const a11y = stat(runs.map((r) => (r.a11y ? r.a11y.critical + r.a11y.serious : null)));
    const phoneRuns = runs.filter((r) => r.mobile);
    const phone = phoneRuns.length
      ? phoneRuns.some((r) => r.mobile?.horizontalOverflow)
        ? 'overflows'
        : `ok, ${fmt(stat(phoneRuns.map((r) => r.mobile?.smallTargets)), 0)} small`
      : '–';
    const lh = stat(
      runs.map((r) =>
        r.lighthouse
          ? (r.lighthouse.performance +
              r.lighthouse.accessibility +
              r.lighthouse.bestPractices +
              r.lighthouse.seo) /
            4
          : null,
      ),
    );
    const contextIn = stat(
      runs.map((r) =>
        r.agent.ran
          ? (r.agent.inputTokens ?? 0) +
            (r.agent.cacheReadTokens ?? 0) +
            (r.agent.cacheWriteTokens ?? 0)
          : null,
      ),
    );
    const time = stat(
      runs.map((r) => (r.agent.durationMs === null ? null : r.agent.durationMs / 1000)),
    );
    const added = stat(runs.map((r) => r.diff.linesAdded));
    const removed = stat(runs.map((r) => r.diff.linesRemoved));
    lines.push(
      [
        '',
        first.task,
        first.arm,
        runs.length,
        range(stat(runs.map((r) => r.quality))),
        `${built}/${runs.length}`,
        fmt(journey, 0, '%'),
        fmt(a11y, 1),
        phone,
        fmt(lh, 0),
        stat(runs.map((r) => r.agent.costUsd))
          ? `$${fmt(stat(runs.map((r) => r.agent.costUsd)), 2)}`
          : '–',
        kTokens(contextIn),
        fmt(stat(runs.map((r) => r.agent.turns)), 0),
        fmt(time, 0, 's'),
        `+${fmt(added, 0)} −${fmt(removed, 0)}`,
        '',
      ]
        .join(' | ')
        .trim(),
    );
  }

  const problems = results.flatMap((r) => {
    const label = `${r.task} / ${r.arm} #${r.repeat}`;
    const out: string[] = [];
    if (r.agent.ran && !r.agent.ok)
      out.push(`- ${label}: agent failed — ${r.agent.error ?? 'unknown'}`);
    if (!r.build.buildOk) out.push(`- ${label}: build failed`);
    for (const [check, error] of Object.entries(r.checkErrors)) {
      out.push(`- ${label}: ${check} check crashed — ${error}`);
    }
    for (const s of r.journey?.steps ?? []) {
      if (!s.pass) out.push(`- ${label}: journey step "${s.name}" failed — ${s.error ?? ''}`);
    }
    return out;
  });
  if (problems.length) lines.push('', '## Failures', '', ...problems);
  if (notMeasured.length)
    lines.push(
      '',
      '## Not measured',
      '',
      ...notMeasured.map((r) => `- ${r.task} / ${r.arm} #${r.repeat}: ${r.invalid}`),
    );

  const setups = new Map<string, string>();
  for (const r of results) {
    if (!r.agent.init || setups.has(r.arm)) continue;
    const i = r.agent.init;
    setups.set(
      r.arm,
      `- **${r.arm}** — model ${i.model ?? '?'}, ${i.tools} tools, ${i.skills} skills, ${i.plugins.length} plugins, ${i.mcpServers.length} MCP servers`,
    );
  }
  if (setups.size) lines.push('', '## What each arm was launched with', '', ...setups.values());

  return lines.join('\n') + '\n';
}
