import { spawn, type ChildProcess } from 'node:child_process';
import { accessSync, constants, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { envValue, killTree, pathDirs } from './platform.ts';

type Json = Record<string, unknown>;
type Listener = (params: Json, sessionId: string | undefined) => void;

const NAMES = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome'];
const WINDOWS_NAMES = ['chrome.exe', 'chromium.exe', 'msedge.exe'];
// On Windows browsers do not put themselves on PATH. Edge, built on Chromium, comes with Windows.
const WINDOWS_ROOTS = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'];
const WINDOWS_PLACES = [
  ['Google', 'Chrome', 'Application', 'chrome.exe'],
  ['Chromium', 'Application', 'chrome.exe'],
  ['Microsoft', 'Edge', 'Application', 'msedge.exe'],
];

/** An installed browser, or null. Nothing is ever downloaded. */
export function findBrowser(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const runnable = (file: string) => {
    try {
      accessSync(file, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  };
  if (env.DOYEN_CHROME) return runnable(env.DOYEN_CHROME) ? env.DOYEN_CHROME : null;
  const windows = platform === 'win32';
  const installed = windows
    ? WINDOWS_PLACES.flatMap((parts) =>
        WINDOWS_ROOTS.map((name) => envValue(env, name, platform))
          .filter((root): root is string => !!root)
          .map((root) => path.join(root, ...parts)),
      )
    : [];
  const onPath = pathDirs(env, platform).flatMap((dir) =>
    (windows ? WINDOWS_NAMES : NAMES).map((name) => path.join(dir, name)),
  );
  return [...installed, ...onPath].find(runnable) ?? null;
}

/**
 * A headless browser driven over a pipe (`--remote-debugging-pipe`), so no debugging port is
 * opened that another local process or web page could reach.
 */
export class Browser {
  private nextId = 1;
  private readonly waiting = new Map<number, { ok: (v: Json) => void; fail: (e: Error) => void }>();
  private readonly listeners = new Map<string, Listener[]>();
  private buffer = '';
  private dead: Error | null = null;
  private readonly child: ChildProcess;
  private readonly profile: string;
  /** Resolves when the browser process is over. */
  private readonly ended: Promise<void>;

  /** `extraArgs` are fixed launch switches chosen by doyen itself, never by a page or a project. */
  constructor(executable: string, extraArgs: string[] = []) {
    this.profile = mkdtempSync(path.join(os.tmpdir(), 'doyen-chrome-'));
    this.child = spawn(
      executable,
      [
        '--headless=new',
        '--remote-debugging-pipe',
        `--user-data-dir=${this.profile}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-sync',
        '--hide-scrollbars',
        ...extraArgs,
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] },
    );
    const output = this.child.stdio[4] as Readable;
    output.on('data', (chunk: Buffer) => this.read(chunk.toString('utf8')));
    // The browser's own words when it cannot start (no usable sandbox, a missing library).
    let said = '';
    this.child.stderr?.on('data', (chunk: Buffer) => {
      if (said.length < 4000) said += chunk.toString('utf8');
    });
    const lost = () => {
      const why = said
        .split('\n')
        .map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim())
        .find((l) => /sandbox|error|cannot|failed|missing|not found/i.test(l));
      const error = new Error(
        why
          ? `The browser could not run: ${why.slice(0, 200)}. Set DOYEN_CHROME to a browser that starts on this machine.`
          : 'The browser closed',
      );
      this.dead ??= error;
      for (const { fail } of this.waiting.values()) fail(this.dead);
      this.waiting.clear();
    };
    // 'close' comes after the process ended and its output was read, so its reason is known.
    this.child.on('close', lost);
    this.child.on('error', lost);
    this.ended = new Promise((resolve) => {
      this.child.once('close', () => resolve());
      this.child.once('error', () => resolve());
    });
    // A browser that dies at start resets both pipes; 'close' reports it, once, with its reason.
    output.on('error', () => undefined);
    (this.child.stdio[3] as Writable).on('error', () => undefined);
  }

  private read(text: string): void {
    this.buffer += text;
    let end: number;
    while ((end = this.buffer.indexOf('\0')) >= 0) {
      const raw = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      let message: Json;
      try {
        message = JSON.parse(raw) as Json;
      } catch {
        continue;
      }
      if (typeof message.id === 'number') {
        const pending = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        if (!pending) continue;
        if (message.error) {
          pending.fail(new Error(String((message.error as Json).message ?? 'CDP error')));
        } else pending.ok((message.result ?? {}) as Json);
      } else if (typeof message.method === 'string') {
        for (const listener of this.listeners.get(message.method) ?? []) {
          listener((message.params ?? {}) as Json, message.sessionId as string | undefined);
        }
      }
    }
  }

  send(method: string, params: Json = {}, sessionId?: string, timeoutMs = 20_000): Promise<Json> {
    const id = this.nextId++;
    // Said at once, with the browser's reason, rather than after a timeout.
    if (this.dead) return Promise.reject(this.dead);
    return new Promise<Json>((ok, fail) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        fail(new Error(`${method} did not answer in ${timeoutMs} ms`));
      }, timeoutMs);
      this.waiting.set(id, {
        ok: (value) => {
          clearTimeout(timer);
          ok(value);
        },
        fail: (error) => {
          clearTimeout(timer);
          fail(error);
        },
      });
      const input = this.child.stdio[3] as Writable;
      input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`, (error) => {
        // A write to a browser that died fails here first; 'close' then says why, so wait for it.
        if (error && this.dead) this.waiting.get(id)?.fail(this.dead);
      });
    });
  }

  /** Returns a function that removes the listener again. */
  on(method: string, listener: Listener): () => void {
    this.listeners.set(method, [...(this.listeners.get(method) ?? []), listener]);
    return () =>
      this.listeners.set(
        method,
        (this.listeners.get(method) ?? []).filter((l) => l !== listener),
      );
  }

  once(method: string, sessionId: string, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (value: boolean) => {
        clearTimeout(timer);
        off();
        resolve(value);
      };
      const timer = setTimeout(() => done(false), timeoutMs);
      const off = this.on(method, (_params, from) => {
        if (from === sessionId) done(true);
      });
    });
  }

  private readonly targets = new Map<string, string>();

  /** A fresh tab; returns the session to address it with. */
  async newPage(): Promise<string> {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    this.targets.set(String(sessionId), String(targetId));
    return String(sessionId);
  }

  async closePage(sessionId: string): Promise<void> {
    const targetId = this.targets.get(sessionId);
    this.targets.delete(sessionId);
    if (targetId) await this.send('Target.closeTarget', { targetId }).catch(() => {});
  }

  async close(): Promise<void> {
    await this.send('Browser.close', {}, undefined, 2000).catch(() => {});
    // Asked to quit, it gets a moment to do that before it is made to: Windows will not delete the
    // profile while any part of the browser still has a file of it open.
    await Promise.race([this.ended, delay(3000, undefined, { ref: false })]);
    if (this.child.exitCode === null && this.child.pid) {
      if (process.platform === 'win32') killTree(this.child.pid);
      else this.child.kill('SIGKILL');
    }
    try {
      rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {
      // A folder left in the temp directory is no reason to fail a check that has finished.
    }
  }
}
