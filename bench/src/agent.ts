import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { exec, tail } from './exec.ts';
import type { AgentInit, AgentResult, Arm } from './types.ts';

// What an agent may run without a prompt inside its throwaway workspace. Anything
// else is denied and shows up as a permission denial in the result.
// This is NOT a sandbox: npm and npx can execute arbitrary code (package scripts),
// with the user's own file access. The allowlist only limits what the agent does
// by accident; see README "Safety".
const ALLOWED_TOOLS = [
  'Read',
  'Edit',
  'Write',
  'Glob',
  'Grep',
  'Bash(npm *)',
  'Bash(npx *)',
  'Bash(git status*)',
  'Bash(git diff*)',
];

// Only what Claude Code and npm need to start and authenticate. Tokens and keys for
// other services in the parent environment are not handed to the agent under test.
const PASSED_ENV = [
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'LANG',
  'LC_ALL',
  'TERM',
  'TMPDIR',
  'XDG_CONFIG_HOME',
  'XDG_CACHE_HOME',
  'XDG_DATA_HOME',
  'XDG_RUNTIME_DIR',
  'DBUS_SESSION_BUS_ADDRESS',
  'CLAUDE_CONFIG_DIR',
  'ANTHROPIC_API_KEY',
];

export function agentEnv(parent: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    PASSED_ENV.filter((key) => parent[key] !== undefined).map((key) => [key, parent[key]]),
  );
}

export const EMPTY_AGENT: AgentResult = {
  ran: false,
  ok: true,
  limitReached: false,
  costUsd: null,
  turns: null,
  durationMs: null,
  inputTokens: null,
  outputTokens: null,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  permissionDenials: null,
  finalText: null,
  init: null,
};

type Json = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null);
const sum = (values: unknown[]): number | null => {
  const nums = values.filter((v): v is number => typeof v === 'number');
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
};

// `subtype` stays "success" when the API itself refused the request, so it cannot name the failure.
function errorText(result: Json): string {
  const detail = typeof result.result === 'string' ? result.result : null;
  if (typeof result.api_error === 'string')
    return detail ? `${result.api_error}: ${detail}` : result.api_error;
  if (typeof result.subtype === 'string' && result.subtype !== 'success') return result.subtype;
  return detail ?? 'agent error';
}

const names = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map((x) => (typeof x === 'string' ? x : String((x as Json)?.name ?? ''))).filter(Boolean)
    : [];

/** Reads the `claude -p --output-format stream-json` event stream. */
export function parseAgentStream(stream: string): AgentResult {
  let init: AgentInit | null = null;
  // A background-task notification starts another turn, so one run can end with several results.
  const results: Json[] = [];
  for (const line of stream.split('\n')) {
    if (!line.startsWith('{')) continue;
    let event: Json;
    try {
      event = JSON.parse(line) as Json;
    } catch {
      continue;
    }
    if (event.type === 'system' && event.subtype === 'init') {
      init = {
        model: typeof event.model === 'string' ? event.model : null,
        tools: names(event.tools).length,
        skills: names(event.skills).length,
        plugins: names(event.plugins),
        mcpServers: names(event.mcp_servers),
      };
    } else if (event.type === 'result') {
      results.push(event);
    }
  }
  if (results.length === 0) {
    return { ...EMPTY_AGENT, ran: true, ok: false, error: 'No result event in agent output', init };
  }
  const failed = results.find((r) => r.is_error === true);
  const usage = results.map((r) => (r.usage ?? {}) as Json);
  const costs = results.map((r) => num(r.total_cost_usd)).filter((v) => v !== null);
  return {
    ran: true,
    ok: !failed,
    error: failed ? errorText(failed) : undefined,
    limitReached: results.some((r) => r.api_error === 'usage_limit_reached'),
    // The cost is a running total for the session; everything else is reported per result.
    costUsd: costs.length ? Math.max(...costs) : null,
    turns: sum(results.map((r) => r.num_turns)),
    durationMs: sum(results.map((r) => r.duration_ms)),
    inputTokens: sum(usage.map((u) => u.input_tokens)),
    outputTokens: sum(usage.map((u) => u.output_tokens)),
    cacheReadTokens: sum(usage.map((u) => u.cache_read_input_tokens)),
    cacheWriteTokens: sum(usage.map((u) => u.cache_creation_input_tokens)),
    permissionDenials: sum(
      results.map((r) =>
        Array.isArray(r.permission_denials) ? r.permission_denials.length : null,
      ),
    ),
    finalText:
      results
        .map((r) => r.result)
        .filter((text) => typeof text === 'string')
        .at(-1)
        ?.slice(0, 6000) ?? null,
    init,
  };
}

export interface AgentRunOptions {
  arm: Arm;
  prompt: string;
  workspace: string;
  artifactsDir: string;
  model: string;
  maxBudgetUsd: number;
  timeoutMs: number;
  /** Extra allowlist entries, the same for every arm (e.g. Bash(pnpm *) for a pnpm project). */
  extraTools?: string[];
}

export async function runClaude(opts: AgentRunOptions): Promise<AgentResult> {
  const args = [
    '--print',
    '--output-format',
    'stream-json',
    '--verbose',
    '--model',
    opts.model,
    '--permission-mode',
    'acceptEdits',
    '--max-budget-usd',
    String(opts.maxBudgetUsd),
    '--no-session-persistence',
    ...(opts.arm.claudeArgs ?? []),
    '--allowedTools',
    ...ALLOWED_TOOLS,
    ...(opts.extraTools ?? []),
  ];
  const env = { ...agentEnv(process.env), ...opts.arm.env };
  // The prompt goes on stdin: --allowedTools is variadic and would swallow it as an argument.
  const out = await exec('claude', args, {
    cwd: opts.workspace,
    env,
    stdin: opts.prompt,
    timeoutMs: opts.timeoutMs,
  });
  await writeFile(path.join(opts.artifactsDir, 'agent.jsonl'), out.stdout);
  if (out.stderr) await writeFile(path.join(opts.artifactsDir, 'agent.stderr.log'), out.stderr);
  const parsed = parseAgentStream(out.stdout);
  if (out.timedOut) return { ...parsed, ok: false, error: `Timed out after ${opts.timeoutMs} ms` };
  if (!parsed.ok && !parsed.error) parsed.error = tail(out.stderr, 5) || `exit ${out.code}`;
  return parsed;
}
