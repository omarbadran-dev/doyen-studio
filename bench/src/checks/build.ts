import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import { exec, tail } from '../exec.ts';
import type { BuildResult } from '../types.ts';

export async function install(dir: string): Promise<{ ok: boolean; log: string }> {
  const out = await exec('npm', ['install', '--no-audit', '--no-fund', '--prefer-offline'], {
    cwd: dir,
    timeoutMs: 300_000,
  });
  return { ok: out.code === 0, log: tail(out.stdout + out.stderr) };
}

export async function build(dir: string): Promise<BuildResult> {
  const installed = await install(dir);
  if (!installed.ok) return { installOk: false, buildOk: false, log: installed.log };
  const out = await exec('npm', ['run', 'build'], { cwd: dir, timeoutMs: 300_000 });
  return { installOk: true, buildOk: out.code === 0, log: tail(out.stdout + out.stderr) };
}

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

export interface Preview {
  url: string;
  stop: () => void;
}

/** Serves the production build, which is what the checks measure. */
export async function startPreview(dir: string): Promise<Preview> {
  const port = await freePort();
  const child: ChildProcess = spawn(
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: dir, stdio: 'ignore', detached: true },
  );
  const url = `http://127.0.0.1:${port}/`;
  // Kill the whole process group: npx spawns vite as a child.
  const stop = () => {
    try {
      if (child.pid) process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  };
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return { url, stop };
    } catch {
      /* not listening yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  stop();
  throw new Error('Preview server did not start within 30 s');
}
