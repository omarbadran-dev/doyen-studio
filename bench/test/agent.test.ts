import { describe, expect, it } from 'vitest';
import { agentEnv, parseAgentStream } from '../src/agent.ts';

const init = {
  type: 'system',
  subtype: 'init',
  model: 'claude-sonnet-5-5',
  tools: ['Read', 'Edit', 'Bash'],
  skills: ['a', 'b'],
  plugins: [{ name: 'superpowers', path: '/x' }],
  mcp_servers: [{ name: 'github', status: 'connected' }],
};
const result = {
  type: 'result',
  subtype: 'success',
  is_error: false,
  total_cost_usd: 0.42,
  num_turns: 7,
  duration_ms: 61000,
  usage: {
    input_tokens: 10,
    output_tokens: 900,
    cache_read_input_tokens: 50000,
    cache_creation_input_tokens: 8000,
  },
  permission_denials: [{ tool_name: 'Bash' }],
};
const limitHit = {
  type: 'result',
  subtype: 'success',
  is_error: true,
  terminal_reason: 'api_error',
  api_error_status: 429,
  api_error: 'usage_limit_reached',
  result: "You've hit your 5-hour limit · resets 1:40am (Africa/Cairo)",
  total_cost_usd: 0,
  num_turns: 1,
  duration_ms: 1275,
  usage: {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  },
  permission_denials: [],
};
const stream = (...events: object[]) => events.map((e) => JSON.stringify(e)).join('\n');

describe('parseAgentStream', () => {
  it('reads setup, cost and usage', () => {
    const parsed = parseAgentStream(stream(init, { type: 'assistant' }, result));
    expect(parsed).toMatchObject({
      ran: true,
      ok: true,
      costUsd: 0.42,
      turns: 7,
      outputTokens: 900,
      cacheReadTokens: 50000,
      permissionDenials: 1,
      init: {
        model: 'claude-sonnet-5-5',
        tools: 3,
        skills: 2,
        plugins: ['superpowers'],
        mcpServers: ['github'],
      },
    });
  });

  it('reports a failed run as not ok', () => {
    const parsed = parseAgentStream(
      stream(init, { ...result, is_error: true, subtype: 'error_max_budget_usd' }),
    );
    expect(parsed.ok).toBe(false);
    expect(parsed.error).toBe('error_max_budget_usd');
  });

  it('names the API error instead of the "success" subtype', () => {
    const parsed = parseAgentStream(stream(init, limitHit));
    expect(parsed.ok).toBe(false);
    expect(parsed.limitReached).toBe(true);
    expect(parsed.error).toBe(
      "usage_limit_reached: You've hit your 5-hour limit · resets 1:40am (Africa/Cairo)",
    );
  });

  it('does not flag an ordinary failure as a usage limit', () => {
    const parsed = parseAgentStream(
      stream(init, { ...result, is_error: true, subtype: 'error_max_budget_usd' }),
    );
    expect(parsed.limitReached).toBe(false);
  });

  it('adds up every result event when a late turn follows the first', () => {
    // A background-task notification starts a second turn, so one run can end with two results.
    const parsed = parseAgentStream(
      stream(
        init,
        { ...result, total_cost_usd: 0.49, num_turns: 25, duration_ms: 108000 },
        {
          ...limitHit,
          total_cost_usd: 0.49,
        },
      ),
    );
    expect(parsed).toMatchObject({
      ok: false,
      limitReached: true,
      costUsd: 0.49,
      turns: 26,
      durationMs: 109275,
      outputTokens: 900,
      cacheReadTokens: 50000,
      permissionDenials: 1,
    });
  });

  it('fails closed when the stream has no result', () => {
    const parsed = parseAgentStream(`not json\n${JSON.stringify(init)}\n{broken`);
    expect(parsed.ok).toBe(false);
    expect(parsed.costUsd).toBeNull();
    expect(parsed.init?.tools).toBe(3);
  });

  it('keeps the closing message, which some tasks are graded on', () => {
    const lines = [init, { ...result, result: 'Done. One decision is open.' }];
    expect(parseAgentStream(lines.map((l) => JSON.stringify(l)).join('\n')).finalText).toBe(
      'Done. One decision is open.',
    );
    expect(parseAgentStream(JSON.stringify(result)).finalText).toBeNull();
  });
});

describe('agentEnv', () => {
  it('passes what the agent needs and drops everything else', () => {
    const env = agentEnv({
      PATH: '/usr/bin',
      HOME: '/home/u',
      GITHUB_TOKEN: 'x',
      AWS_SECRET_ACCESS_KEY: 'x',
      CLAUDECODE: '1',
      CLAUDE_CODE_ENTRYPOINT: 'cli',
    });
    expect(env).toEqual({ PATH: '/usr/bin', HOME: '/home/u' });
  });
});
