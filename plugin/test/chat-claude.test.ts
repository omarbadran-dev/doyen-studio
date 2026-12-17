import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ClaudeChat, describe, type ChatEvent } from '../chat/claude.ts';

const fake = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fake-claude.mjs');

async function start(mode: string, events: ChatEvent[]) {
  return await ClaudeChat.start({
    program: process.execPath,
    before: [fake],
    dir: process.cwd(),
    env: { ...process.env, FAKE_MODE: mode },
    emit: (e) => events.push(e),
  });
}

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25));
  assert.ok(ok(), 'timed out waiting');
};

test('a turn: text in pieces, a question, the answer, the result', async () => {
  const events: ChatEvent[] = [];
  const chat = await start('tool', events);
  chat.send('hi');
  await until(() => events.some((e) => e.kind === 'question'));
  const text = events.filter((e) => e.kind === 'text').map((e) => (e as { text: string }).text);
  assert.deepEqual(text, ['Hel', 'lo'], 'the finished message is not shown twice');
  const question = events.find((e) => e.kind === 'question');
  assert.ok(question && question.kind === 'question');
  assert.equal(question.act.kind, 'run');
  assert.equal(question.act.detail, 'echo hi');
  assert.equal(question.always, true);
  chat.reply(question.id, 'yes');
  await until(() => events.some((e) => e.kind === 'done'));
  assert.deepEqual(
    events.find((e) => e.kind === 'done'),
    { kind: 'done', state: 'ok' },
  );
  const finished = events.filter((e) => e.kind === 'action').at(-1);
  assert.ok(finished && finished.kind === 'action');
  assert.equal(finished.status, 'finished');
  assert.equal(finished.act.detail, 'hi');
  assert.deepEqual(
    events.find((e) => e.kind === 'tokens'),
    { kind: 'tokens', input: 12, output: 5, cached: 2, cost: 0.01 },
  );
  assert.equal(chat.session, 's1');
  chat.send('again'); // a second turn is allowed once the first is over
  chat.close();
});

test('a no is passed on and the action shows as declined', async () => {
  const events: ChatEvent[] = [];
  const chat = await start('tool', events);
  chat.send('hi');
  await until(() => events.some((e) => e.kind === 'question'));
  chat.reply((events.find((e) => e.kind === 'question') as { id: string }).id, 'no');
  await until(() => events.some((e) => e.kind === 'done'));
  assert.ok(events.some((e) => e.kind === 'action' && e.status === 'declined'));
  chat.close();
});

test('only one turn at a time, and none after the end', async () => {
  const events: ChatEvent[] = [];
  const chat = await start('hang', events);
  chat.send('one');
  assert.throws(() => chat.send('two'), /still answering/);
  chat.close();
  assert.throws(() => chat.send('three'), /ended/);
});

test('stopping ends the turn as stopped', async () => {
  const events: ChatEvent[] = [];
  const chat = await start('hang', events);
  chat.send('one');
  await chat.stop();
  await until(() => events.some((e) => e.kind === 'done'));
  assert.deepEqual(
    events.find((e) => e.kind === 'done'),
    { kind: 'done', state: 'stopped' },
  );
  chat.close();
});

test('the program dying mid-turn is reported, not silent', async () => {
  const events: ChatEvent[] = [];
  const chat = await start('die', events);
  chat.send('hi');
  await until(() => events.some((e) => e.kind === 'ended'));
  assert.ok(events.some((e) => e.kind === 'problem'));
  assert.deepEqual(
    events.find((e) => e.kind === 'done'),
    { kind: 'done', state: 'failed' },
  );
  chat.close();
});

test('a program that is not there fails to start with a reason', async () => {
  await assert.rejects(
    ClaudeChat.start({
      program: 'doyen-no-such-program',
      dir: process.cwd(),
      env: process.env,
      emit: () => undefined,
    }),
    /did not answer/,
  );
});

test('tools are described in a few words', () => {
  const dir = path.resolve('/project');
  assert.deepEqual(describe(dir, 'Read', { file_path: path.join(dir, 'a', 'b.ts') }), {
    kind: 'read',
    title: 'a/b.ts',
    detail: '',
  });
  assert.equal(
    describe(dir, 'Edit', { file_path: path.join(dir, 'x'), old_string: 'a', new_string: 'b' })
      .detail,
    '- a\n+ b',
  );
  assert.equal(describe(dir, 'Bash', { command: 'ls\n -la' }).title, 'ls -la');
  assert.equal(describe(dir, 'Bash', { command: 'ls\n -la' }).detail, 'ls\n -la');
  assert.equal(describe(dir, 'Mystery', { a: 1 }).kind, 'other');
});
