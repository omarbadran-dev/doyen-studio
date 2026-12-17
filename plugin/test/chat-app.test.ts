import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fold, linesOf, visible, type Entry } from '../chat/app.ts';

const act = { kind: 'run', title: 'ls', detail: 'ls' } as const;

test('text that arrives in pieces joins into one message', () => {
  let all: Entry[] = [];
  all = fold(all, { kind: 'text', id: 'm-0', text: 'Hel' });
  all = fold(all, { kind: 'text', id: 'm-0', text: 'lo' });
  all = fold(all, { kind: 'text', id: 'm-1', text: 'Next' });
  assert.deepEqual(
    all.map((e) => e.text),
    ['Hello', 'Next'],
  );
});

test('an action is one line that changes as it goes', () => {
  let all: Entry[] = [];
  all = fold(all, { kind: 'action', id: 't1', act, status: 'running' });
  all = fold(all, { kind: 'action', id: 't1', act, status: 'finished' });
  assert.equal(all.length, 1);
  assert.equal(all[0]?.status, 'finished');
});

test('a failed action shows why, a finished one does not', () => {
  const broke = linesOf(
    {
      key: 'a',
      role: 'action',
      text: '',
      act: { ...act, detail: 'no such file' },
      status: 'broke',
    },
    80,
  );
  assert.ok(broke.some((l) => l.text.includes('no such file')));
  const ok = linesOf(
    {
      key: 'a',
      role: 'action',
      text: '',
      act: { ...act, detail: 'lots of output' },
      status: 'finished',
    },
    80,
  );
  assert.equal(ok.length, 1);
});

test('long lines wrap to the width, and only the end of the chat is shown', () => {
  const entries: Entry[] = [1, 2, 3, 4, 5].map((n) => ({
    key: String(n),
    role: 'claude',
    text: `message ${n} ` + 'word '.repeat(30),
  }));
  const lines = visible(entries, 40, 6, 0);
  assert.equal(lines.length, 6);
  assert.ok(lines.every((l) => l.text.length <= 40));
  assert.ok(lines.some((l) => l.text.includes('word')));
  const older = visible(entries, 40, 6, 12);
  assert.notDeepEqual(older, lines, 'scrolling up shows earlier lines');
});
