import { describe, expect, it } from 'vitest';
import { EMPTY_AGENT } from '../src/agent.ts';
import { renderReport } from '../src/report.ts';
import type { RunResult } from '../src/types.ts';

const run = (task: string, extra: Partial<RunResult> = {}): RunResult => ({
  runId: 'r1',
  task,
  arm: 'user',
  repeat: 1,
  model: 'claude-sonnet-5-5',
  agent: { ...EMPTY_AGENT, ran: true, costUsd: 0.3, turns: 10, durationMs: 40000 },
  build: { installOk: true, buildOk: true, log: '' },
  checkErrors: {},
  diff: { filesChanged: 1, linesAdded: 10, linesRemoved: 2 },
  quality: 95,
  artifactsDir: 'r1/x',
  ...extra,
});

describe('renderReport', () => {
  it('keeps a run that was not measured out of the scores', () => {
    const report = renderReport('r1', [
      run('booking-form'),
      run('one-line-fix', { quality: 0, invalid: 'usage_limit_reached: resets 1:40am' }),
    ]);
    const table = report.split('\n').filter((line) => line.startsWith('|'));
    expect(table.some((line) => line.includes('booking-form'))).toBe(true);
    expect(table.some((line) => line.includes('one-line-fix'))).toBe(false);
    expect(report).toContain('## Not measured');
    expect(report).toContain('- one-line-fix / user #1: usage_limit_reached: resets 1:40am');
  });
});
