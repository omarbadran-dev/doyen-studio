import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listTaskIds, loadTask } from '../src/tasks.ts';

describe('task definitions', () => {
  const ids = listTaskIds();

  it('finds the tasks', () => {
    expect(ids.length).toBeGreaterThanOrEqual(4);
  });

  it.each(ids)('%s is complete', (id) => {
    const task = loadTask(id);
    expect(task.prompt.length).toBeGreaterThan(40);
    expect(task.maxBudgetUsd).toBeGreaterThan(0);
    expect(existsSync(path.join(task.dir, 'journey.ts'))).toBe(true);
    expect(existsSync(path.join(task.dir, 'solution'))).toBe(true);
  });

  it.each(ids)('%s does not leak its checks into the prompt', (id) => {
    const task = loadTask(id);
    expect(task.prompt).not.toMatch(/journey|playwright|axe|lighthouse|benchmark/i);
  });
});
