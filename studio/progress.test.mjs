// node --test studio/progress.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { progress } from './progress.mjs';

const issue = (number, state, ...labels) => ({ number, state, labels });

test('weights: major 3, check 2, other 1', () => {
  const p = progress([issue(1, 'closed', 'major'), issue(2, 'open', 'check'), issue(3, 'open')]);
  assert.equal(p.percent, 50);
  assert.deepEqual(p.tasks, { done: 1, total: 2 });
  assert.deepEqual(p.checks, { done: 0, total: 1 });
});

test('an open issue with an open pull request counts half', () => {
  assert.equal(progress([issue(1, 'open'), issue(2, 'open')], new Set([1])).percent, 25);
});

test('never rounds up to 100 while anything is open', () => {
  const many = Array.from({ length: 300 }, (_, i) => issue(i, 'closed'));
  assert.equal(progress([...many, issue(999, 'open')]).percent, 99);
  assert.equal(progress(many).percent, 100);
});

test('an empty list is 0, not a crash', () => {
  assert.equal(progress([]).percent, 0);
});

test('the backlog is well formed', () => {
  const backlog = JSON.parse(readFileSync(new URL('./issues.json', import.meta.url), 'utf8'));
  assert.equal(new Set(backlog.map((i) => i.title)).size, backlog.length, 'titles are unique');
  for (const i of backlog) {
    assert.ok(i.title && i.body, i.title);
    assert.ok(['open', 'closed'].includes(i.state), i.title);
    assert.ok(i.labels.some((l) => l === 'research' || /^phase-\d$/.test(l)), i.title);
  }
  for (let phase = 0; phase <= 6; phase++) {
    assert.ok(
      backlog.some((i) => i.labels.includes(`phase-${phase}`) && i.labels.includes('check')),
      `phase ${phase} has a human check`,
    );
  }
});
