import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { CheckName, TaskDef } from './types.ts';

export const BENCH_ROOT = path.resolve(import.meta.dirname, '..');
export const TASKS_DIR = path.join(BENCH_ROOT, 'tasks');
export const FIXTURES_DIR = path.join(BENCH_ROOT, 'fixtures');

const CHECKS: CheckName[] = ['journey', 'a11y', 'mobile', 'lighthouse'];

export function loadTask(id: string): TaskDef {
  const dir = path.join(TASKS_DIR, id);
  const file = path.join(dir, 'task.json');
  if (!existsSync(file)) throw new Error(`Unknown task "${id}" (no ${file})`);
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<TaskDef>;
  if (!raw.title || !raw.fixture || !Array.isArray(raw.checks)) {
    throw new Error(`${file}: "title", "fixture" and "checks" are required`);
  }
  for (const check of raw.checks) {
    if (!CHECKS.includes(check)) throw new Error(`${file}: unknown check "${check}"`);
  }
  if (!existsSync(path.join(FIXTURES_DIR, raw.fixture))) {
    throw new Error(`${file}: fixture "${raw.fixture}" does not exist`);
  }
  if (raw.startFrom && !existsSync(path.join(TASKS_DIR, raw.startFrom, 'solution'))) {
    throw new Error(`${file}: startFrom "${raw.startFrom}" has no reference solution`);
  }
  return {
    id,
    title: raw.title,
    fixture: raw.fixture,
    checks: raw.checks,
    maxBudgetUsd: raw.maxBudgetUsd ?? 3,
    path: raw.path,
    startFrom: raw.startFrom,
    dir,
    prompt: readFileSync(path.join(dir, 'prompt.md'), 'utf8').trim(),
  };
}

export function listTaskIds(): string[] {
  return readdirSync(TASKS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(TASKS_DIR, d.name, 'task.json')))
    .map((d) => d.name)
    .sort();
}
