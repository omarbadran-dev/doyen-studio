// A stand-in for Claude Code's stream-json conversation, for the chat's tests.
import readline from 'node:readline';

const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const mode = process.env.FAKE_MODE ?? 'tool';
let waitingFor = null;
let turn = 0;

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (m.type === 'control_request' && m.request.subtype === 'initialize') {
    out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: {} } });
  } else if (m.type === 'control_request' && m.request.subtype === 'interrupt') {
    out({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: {} } });
    out({ type: 'result', subtype: 'error_during_execution', is_error: false, usage: {}, total_cost_usd: 0 });
  } else if (m.type === 'user') {
    turn += 1;
    const mid = `m${turn}`;
    const tid = `t${turn}`;
    out({ type: 'system', subtype: 'init', session_id: 's1' });
    if (mode === 'die') process.exit(3);
    if (mode === 'hang') return;
    out({ type: 'stream_event', event: { type: 'message_start', message: { id: mid } } });
    out({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hel' } } });
    out({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'lo' } } });
    out({ type: 'assistant', message: { id: mid, content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', id: tid, name: 'Bash', input: { command: 'echo hi' } }] } });
    waitingFor = `q${turn}`;
    out({ type: 'control_request', request_id: `q${turn}`, request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'echo hi' }, tool_use_id: tid, permission_suggestions: [{ type: 'addRules' }] } });
  } else if (m.type === 'control_response' && m.response.request_id === waitingFor) {
    const allowed = m.response.response.behavior === 'allow';
    out({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${turn}`, content: allowed ? 'hi' : 'denied', is_error: !allowed }] } });
    out({ type: 'result', subtype: 'success', is_error: false, total_cost_usd: 0.01, usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 2 } });
  }
});
