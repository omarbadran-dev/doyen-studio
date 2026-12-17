import { cp, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exec } from './exec.ts';
import { FIXTURES_DIR, TASKS_DIR } from './tasks.ts';
import type { DiffStats, TaskDef } from './types.ts';

// Workspaces live outside the repo: node_modules is large, and the agent under
// test must not be able to see the hidden checks or the reference solutions.
export const RUNS_ROOT =
  process.env.DOYEN_BENCH_RUNS ?? path.join(os.homedir(), '.cache', 'doyen-bench', 'runs');

const GIT_ID = ['-c', 'user.name=doyen-bench', '-c', 'user.email=bench@localhost'];

export interface Workspace {
  dir: string;
  artifactsDir: string;
}

export function existingWorkspace(
  runId: string,
  task: TaskDef,
  armId: string,
  repeat: number,
): Workspace {
  const base = path.join(RUNS_ROOT, runId, `${task.id}__${armId}__${repeat}`);
  if (!existsSync(path.join(base, 'ws'))) throw new Error(`No kept workspace at ${base}`);
  return { dir: path.join(base, 'ws'), artifactsDir: path.join(base, 'artifacts') };
}

export async function createWorkspace(
  runId: string,
  task: TaskDef,
  armId: string,
  repeat: number,
): Promise<Workspace> {
  const base = path.join(RUNS_ROOT, runId, `${task.id}__${armId}__${repeat}`);
  const dir = path.join(base, 'ws');
  const artifactsDir = path.join(base, 'artifacts');
  await rm(base, { recursive: true, force: true });
  await mkdir(artifactsDir, { recursive: true });
  await cp(path.join(FIXTURES_DIR, task.fixture), dir, {
    recursive: true,
    filter: (src) => !src.split(path.sep).includes('node_modules'),
  });
  if (task.startFrom) {
    await cp(path.join(TASKS_DIR, task.startFrom, 'solution'), dir, {
      recursive: true,
      force: true,
    });
  }
  // A baseline commit lets us measure exactly what the agent changed.
  await exec('git', ['init', '-q'], { cwd: dir });
  await exec('git', ['add', '-A'], { cwd: dir });
  await exec('git', [...GIT_ID, 'commit', '-q', '-m', 'fixture baseline'], { cwd: dir });
  return { dir, artifactsDir };
}

export async function applyReference(task: TaskDef, ws: Workspace): Promise<void> {
  const solution = path.join(task.dir, 'solution');
  if (!existsSync(solution)) throw new Error(`Task ${task.id} has no reference solution`);
  await cp(solution, ws.dir, { recursive: true, force: true });
}

export async function diffStats(ws: Workspace): Promise<DiffStats> {
  await exec('git', ['add', '-A'], { cwd: ws.dir });
  const out = await exec(
    'git',
    ['diff', '--cached', '--numstat', '--', '.', ':!package-lock.json'],
    {
      cwd: ws.dir,
    },
  );
  let filesChanged = 0;
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const line of out.stdout.split('\n')) {
    const [added, removed] = line.split('\t');
    if (added === undefined || removed === undefined) continue;
    filesChanged += 1;
    linesAdded += Number(added) || 0;
    linesRemoved += Number(removed) || 0;
  }
  return { filesChanged, linesAdded, linesRemoved };
}

/** Drops node_modules and build output but keeps the source the agent produced. */
export async function pruneWorkspace(ws: Workspace): Promise<void> {
  await rm(path.join(ws.dir, 'node_modules'), { recursive: true, force: true });
  await rm(path.join(ws.dir, 'dist'), { recursive: true, force: true });
}
