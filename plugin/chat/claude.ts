import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';

/**
 * A conversation with Claude Code, driven the way Anthropic's Agent SDK drives it: JSON lines both
 * ways, and its questions before acting come to us. This is the same conversation Doyen Studio
 * has, written for the terminal.
 *
 * It always runs with --bare, which can use only an API key, never the login of a Claude plan:
 * Anthropic does not clearly allow a plan behind another app's own screens. A plan is used in the
 * terminal, where Claude Code runs as itself. --bare also leaves out the hooks in a project's
 * settings, which would otherwise run without asking. It has three tools: Read, Edit and Bash.
 */

export type Choice = 'yes' | 'always' | 'no';
export type Status = 'running' | 'finished' | 'broke' | 'declined';
export interface Act {
  kind: 'run' | 'read' | 'edit' | 'search' | 'web' | 'other';
  title: string;
  /** The whole thing it wants to do: a yes must be to all of it. */
  detail: string;
}

export type ChatEvent =
  | { kind: 'text' | 'thought'; id: string; text: string }
  | { kind: 'action'; id: string; act: Act; status: Status }
  | { kind: 'question'; id: string; act: Act; always: boolean }
  | { kind: 'answer'; id: string; choice: Choice }
  | { kind: 'tokens'; input: number; output: number; cached: number; cost: number }
  | { kind: 'done'; state: 'ok' | 'failed' | 'stopped' }
  | { kind: 'problem'; text: string }
  | { kind: 'ended' };

export interface ChatOptions {
  /** The claude program; "claude" unless a test brings its own. */
  program?: string;
  /** Arguments before Claude Code's own, for a test's stand-in. */
  before?: string[];
  dir: string;
  env: NodeJS.ProcessEnv;
  model?: string;
  emit: (event: ChatEvent) => void;
}

const MAX_DETAIL = 4000;
const clip = (text: string, max = MAX_DETAIL) =>
  text.length > max ? `${text.slice(0, max)}…` : text;
const oneLine = (text: string) => clip(text.replace(/\s+/g, ' ').trim(), 120);

/** A path as the person knows it: inside the project, relative to it. */
function within(dir: string, file: string): string {
  if (!file) return '';
  const rel = path.relative(dir, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel)
    ? rel.split(path.sep).join('/')
    : file;
}

function changes(before: string, after: string): string {
  const out: string[] = [];
  if (before) out.push(...before.split('\n').map((line) => `- ${line}`));
  if (after) out.push(...after.split('\n').map((line) => `+ ${line}`));
  return clip(out.join('\n'));
}

type Input = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Describes one of Claude Code's tools in a few words. */
export function describe(dir: string, tool: string, input: Input): Act {
  const file = within(dir, str(input.file_path) || str(input.notebook_path) || str(input.path));
  switch (tool) {
    case 'Bash':
    case 'PowerShell':
      return { kind: 'run', title: oneLine(str(input.command)), detail: clip(str(input.command)) };
    case 'Read':
    case 'LS':
      return { kind: 'read', title: file, detail: '' };
    case 'Write':
      return { kind: 'edit', title: file, detail: changes('', str(input.content)) };
    case 'Edit':
      return {
        kind: 'edit',
        title: file,
        detail: changes(str(input.old_string), str(input.new_string)),
      };
    case 'MultiEdit': {
      const edits = Array.isArray(input.edits) ? (input.edits as Input[]) : [];
      const all = edits.map((e) => changes(str(e.old_string), str(e.new_string))).join('\n');
      return { kind: 'edit', title: file, detail: clip(all) };
    }
    case 'NotebookEdit':
      return { kind: 'edit', title: file, detail: '' };
    case 'Glob':
    case 'Grep':
      return { kind: 'search', title: oneLine(str(input.pattern)), detail: '' };
    case 'WebFetch':
      return { kind: 'web', title: str(input.url), detail: '' };
    case 'WebSearch':
      return { kind: 'web', title: oneLine(str(input.query)), detail: '' };
    case 'Task':
    case 'Agent':
      return { kind: 'other', title: oneLine(str(input.description) || tool), detail: '' };
  }
  return { kind: 'other', title: tool, detail: clip(JSON.stringify(input)) };
}

/** A tool's output is a string or a list of blocks. */
function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((b) => (b && typeof (b as Input).text === 'string' ? str((b as Input).text) : ''))
    .filter(Boolean)
    .join('\n');
}

/** Says what went wrong in plain words where it can. */
function problemOf(subtype: string, text: string): string {
  const lower = text.toLowerCase();
  for (const sign of [
    'invalid api key',
    'invalid x-api-key',
    'authentication_error',
    'api error: 401',
  ]) {
    if (lower.includes(sign)) return 'The API key was not accepted. Check ANTHROPIC_API_KEY.';
  }
  if (subtype === 'error_max_turns')
    return 'It stopped after many steps. Send “continue” to go on.';
  return text || `Something went wrong (${subtype})`;
}

interface Ask {
  tool: string;
  input: unknown;
  suggestions: unknown;
}

export class ClaudeChat {
  private child: ChildProcessWithoutNullStreams;
  private buffer = '';
  private errors = '';
  private requests = 0;
  private waiting = new Map<string, (r: Input) => void>();
  private asks = new Map<string, Ask>();
  private acts = new Map<string, Act>();
  private streamed = new Set<string>();
  private message = '';
  private cost = 0;
  private busy = false;
  private stopping = false;
  private closed = false;
  private ended = false;
  session = '';

  private o: ChatOptions;

  private constructor(o: ChatOptions) {
    this.o = o;
    const program = o.program ?? 'claude';
    const args = [
      ...(o.before ?? []),
      '--bare',
      '--print',
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--permission-prompt-tool',
      'stdio',
      '--add-dir',
      '.', // reads the project's CLAUDE.md, which --bare skips
    ];
    if (o.model) args.push('--model', o.model);
    // npm installs the program as a .cmd script on Windows, which only cmd.exe can start.
    const viaCmd = process.platform === 'win32' && !/\.exe$/i.test(program);
    this.child = viaCmd
      ? spawn('cmd.exe', ['/d', '/s', '/c', program, ...args], { cwd: o.dir, env: o.env })
      : spawn(program, args, { cwd: o.dir, env: o.env });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk: string) => this.read(chunk));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on(
      'data',
      (chunk: string) => (this.errors = (this.errors + chunk).slice(-2000)),
    );
    this.child.on('error', (error) => this.end(error.message));
    this.child.on('close', () => this.end(''));
  }

  /** Runs Claude Code and waits until it is ready. */
  static async start(o: ChatOptions): Promise<ClaudeChat> {
    const chat = new ClaudeChat(o);
    try {
      await chat.request({ subtype: 'initialize', hooks: null }, 20_000);
    } catch (error) {
      const why = chat.errors.trim() || (error instanceof Error ? error.message : String(error));
      chat.close();
      throw new Error(`Claude Code did not answer: ${why}`, { cause: error });
    }
    return chat;
  }

  send(text: string): void {
    if (this.closed) throw new Error('The conversation has ended.');
    if (this.busy) throw new Error('Claude is still answering.');
    this.busy = true;
    this.write({
      type: 'user',
      session_id: '',
      parent_tool_use_id: null,
      message: { role: 'user', content: text },
    });
  }

  async stop(): Promise<void> {
    if (!this.busy) return;
    this.stopping = true;
    await this.request({ subtype: 'interrupt' }, 10_000).catch(() => undefined);
  }

  reply(id: string, choice: Choice): void {
    const ask = this.asks.get(id);
    if (!ask) throw new Error('There is no such question.');
    this.asks.delete(id);
    let response: Input = { behavior: 'deny', message: 'The user said no.' };
    if (choice !== 'no') {
      response = { behavior: 'allow', updatedInput: ask.input };
      if (choice === 'always' && Array.isArray(ask.suggestions) && ask.suggestions.length) {
        response.updatedPermissions = ask.suggestions;
      }
    }
    const act = this.acts.get(ask.tool);
    if (act && choice === 'no')
      this.o.emit({ kind: 'action', id: ask.tool, act, status: 'declined' });
    this.write({
      type: 'control_response',
      response: { subtype: 'success', request_id: id, response },
    });
    this.o.emit({ kind: 'answer', id, choice });
  }

  async setModel(model: string): Promise<void> {
    await this.request({ subtype: 'set_model', model: model || null }, 10_000);
  }

  close(): void {
    this.closed = true;
    this.child.kill();
  }

  private write(message: Input): void {
    if (!this.child.stdin.writable) return;
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  /** Asks Claude Code something about itself and waits for the answer. */
  private request(body: Input, timeoutMs: number): Promise<Input> {
    return new Promise((resolve, reject) => {
      const id = `doyen-${++this.requests}`;
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        reject(new Error('no answer in time'));
      }, timeoutMs);
      this.waiting.set(id, (reply) => {
        clearTimeout(timer);
        if (reply.subtype === 'error') reject(new Error(str(reply.error)));
        else resolve((reply.response as Input) ?? {});
      });
      this.write({ type: 'control_request', request_id: id, request: body });
    });
  }

  /** The program ended: say so, and fail whatever still waits. */
  private end(why: string): void {
    if (this.closed || this.ended) return;
    this.ended = true;
    const busy = this.busy;
    this.busy = false;
    for (const [, answer] of this.waiting) answer({ subtype: 'error', error: 'Claude Code ended' });
    this.waiting.clear();
    if (busy) {
      this.o.emit({
        kind: 'problem',
        text: `Claude Code stopped: ${why || this.errors.trim()}`.trim(),
      });
      this.o.emit({ kind: 'done', state: 'failed' });
    }
    this.o.emit({ kind: 'ended' });
  }

  private read(chunk: string): void {
    this.buffer += chunk;
    let at: number;
    while ((at = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, at).trim();
      this.buffer = this.buffer.slice(at + 1);
      if (!line) continue;
      try {
        this.handle(JSON.parse(line) as Input);
      } catch {
        // not one of its messages
      }
    }
  }

  private handle(m: Input): void {
    switch (m.type) {
      case 'control_response': {
        const r = (m.response ?? {}) as Input;
        const answer = this.waiting.get(str(r.request_id));
        this.waiting.delete(str(r.request_id));
        answer?.(r);
        return;
      }
      case 'control_request':
        return this.asked(str(m.request_id), (m.request ?? {}) as Input);
      case 'control_cancel_request': {
        if (this.asks.delete(str(m.request_id))) {
          this.o.emit({ kind: 'answer', id: str(m.request_id), choice: 'no' });
        }
        return;
      }
      case 'system':
        if (m.subtype === 'init' && str(m.session_id)) this.session = str(m.session_id);
        return;
      case 'stream_event':
        if (m.parent_tool_use_id == null) this.piece((m.event ?? {}) as Input);
        return;
      case 'assistant':
        return this.assistant((m.message ?? {}) as Input, m.parent_tool_use_id != null);
      case 'user':
        return this.results((m.message ?? {}) as Input);
      case 'result':
        return this.result(m);
    }
  }

  /** Shows a reply as it is written. */
  private piece(e: Input): void {
    if (e.type === 'message_start') this.message = str(((e.message ?? {}) as Input).id);
    const delta = (e.delta ?? {}) as Input;
    const text =
      delta.type === 'text_delta'
        ? str(delta.text)
        : delta.type === 'thinking_delta'
          ? str(delta.thinking)
          : '';
    if (!text) return;
    this.streamed.add(this.message);
    this.o.emit({
      kind: delta.type === 'text_delta' ? 'text' : 'thought',
      id: `${this.message}-${String(e.index ?? 0)}`,
      text,
    });
  }

  /** A finished part of a reply: what it does, and its text if that did not arrive in pieces. */
  private assistant(m: Input, fromHelper: boolean): void {
    const id = str(m.id);
    for (const block of Array.isArray(m.content) ? (m.content as Input[]) : []) {
      if (block.type === 'tool_use') {
        const act = describe(this.o.dir, str(block.name), (block.input ?? {}) as Input);
        this.acts.set(str(block.id), act);
        this.o.emit({ kind: 'action', id: str(block.id), act, status: 'running' });
      } else if (fromHelper || this.streamed.has(id)) {
        continue;
      } else if (block.type === 'text' && str(block.text)) {
        this.o.emit({ kind: 'text', id, text: str(block.text) });
      } else if (block.type === 'thinking' && str(block.thinking)) {
        this.o.emit({ kind: 'thought', id, text: str(block.thinking) });
      }
    }
  }

  /** What came out of the things it did. */
  private results(m: Input): void {
    if (!Array.isArray(m.content)) return; // our own message, sent back
    for (const block of m.content as Input[]) {
      if (block.type !== 'tool_result') continue;
      const id = str(block.tool_use_id);
      const act = this.acts.get(id);
      if (!act) continue;
      this.acts.delete(id);
      const broke = block.is_error === true;
      const shown: Act =
        act.kind === 'run' || act.kind === 'search' || broke
          ? { ...act, detail: clip(textOf(block.content)) }
          : act;
      this.o.emit({ kind: 'action', id, act: shown, status: broke ? 'broke' : 'finished' });
    }
  }

  /** Whether it may do something. */
  private asked(id: string, r: Input): void {
    if (r.subtype !== 'can_use_tool') {
      this.write({
        type: 'control_response',
        response: { subtype: 'error', request_id: id, error: 'not supported by Doyen' },
      });
      return;
    }
    const input = (r.input ?? {}) as Input;
    const act = describe(this.o.dir, str(r.tool_name), input);
    this.asks.set(id, { tool: str(r.tool_use_id), input, suggestions: r.permission_suggestions });
    const always = Array.isArray(r.permission_suggestions) && r.permission_suggestions.length > 0;
    this.o.emit({ kind: 'question', id, act, always });
  }

  /** The end of a turn. */
  private result(m: Input): void {
    const usage = (m.usage ?? {}) as Record<string, number>;
    const cached = usage.cache_read_input_tokens ?? 0;
    const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + cached;
    const output = usage.output_tokens ?? 0;
    const total = typeof m.total_cost_usd === 'number' ? m.total_cost_usd : 0;
    const spent = total > this.cost ? total - this.cost : 0;
    if (total > this.cost) this.cost = total;
    const stopped = this.stopping;
    this.busy = false;
    this.stopping = false;
    if (input + output > 0) this.o.emit({ kind: 'tokens', input, output, cached, cost: spent });
    const errors = Array.isArray(m.errors) ? (m.errors as string[]).join('\n') : '';
    const failed = m.is_error === true || (str(m.subtype) !== '' && m.subtype !== 'success');
    if (stopped) this.o.emit({ kind: 'done', state: 'stopped' });
    else if (failed) {
      this.o.emit({ kind: 'problem', text: problemOf(str(m.subtype), str(m.result) || errors) });
      this.o.emit({ kind: 'done', state: 'failed' });
    } else this.o.emit({ kind: 'done', state: 'ok' });
  }
}
