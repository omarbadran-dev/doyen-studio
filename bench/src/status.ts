import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { RUNS_ROOT } from './workspace.ts';

/** One small file that other tools (a status line, a watcher) can poll to see a run's progress. */
export const STATUS_FILE = path.join(RUNS_ROOT, '..', 'status.json');

export interface RunStatus {
  runId: string;
  /** Lets a reader tell a live run from one that was killed without finishing. */
  pid: number;
  startedAt: number;
  total: number;
  done: number;
  current: string;
  stage: string;
  spentUsd: number;
  capUsd: number;
  finished: boolean;
}

export function createStatus(runId: string, total: number, capUsd: number) {
  const status: RunStatus = {
    runId,
    pid: process.pid,
    startedAt: Date.now(),
    total,
    done: 0,
    current: '',
    stage: 'starting',
    spentUsd: 0,
    capUsd,
    finished: false,
  };
  const write = () => {
    try {
      mkdirSync(path.dirname(STATUS_FILE), { recursive: true });
      writeFileSync(STATUS_FILE, JSON.stringify(status));
    } catch {
      // Progress reporting must never break a paid run.
    }
  };
  write();
  return {
    update(patch: Partial<RunStatus>) {
      Object.assign(status, patch);
      write();
    },
    get: () => status,
  };
}
