#!/usr/bin/env node
// Puts the backlog in studio/issues.json on GitHub.
//   node studio/create-issues.mjs            preview only, changes nothing
//   node studio/create-issues.mjs --apply    create them (needs the GitHub CLI, signed in)
// Safe to run again: an issue whose title already exists is skipped.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const backlog = JSON.parse(readFileSync(new URL('./issues.json', import.meta.url), 'utf8'));
const apply = process.argv.includes('--apply');
const cwd = fileURLToPath(new URL('..', import.meta.url));
const gh = (...args) => execFileSync('gh', args, { cwd, encoding: 'utf8' }).trim();

const LABELS = {
  research: ['5319e7', 'Research and design documents'],
  major: ['be351c', 'Big piece of work (counts 3 in the progress ring)'],
  check: ['fbca04', 'A person has to verify it (counts 2)'],
  v1: ['0e8a16', 'Ships in version 1'],
  launch: ['1d76db', 'Getting Studio to people'],
  'phase-0': ['c5def5', 'Foundations: Doyen itself and Windows'],
  'phase-1': ['c5def5', 'Studio shell'],
  'phase-2': ['c5def5', 'Agents and models'],
  'phase-3': ['c5def5', 'Client documents'],
  'phase-4': ['c5def5', 'Building sites'],
  'phase-5': ['c5def5', 'Images and marketing'],
  'phase-6': ['c5def5', 'Local model'],
};

let existing = new Set();
if (apply) {
  existing = new Set(
    JSON.parse(gh('issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'title')).map((i) => i.title),
  );
  for (const [name, [color, description]] of Object.entries(LABELS))
    gh('label', 'create', name, '--color', color, '--description', description, '--force');
}

let count = 0;
for (const issue of backlog) {
  if (existing.has(issue.title)) continue;
  const done = issue.state === 'closed' ? ' (done: will be closed)' : '';
  console.log(`${apply ? 'creating' : 'would create'}  [${issue.labels.join(', ')}]  ${issue.title}${done}`);
  count += 1;
  if (!apply) continue;
  const url = gh('issue', 'create', '--title', issue.title, '--body', issue.body, ...issue.labels.flatMap((l) => ['--label', l]));
  if (issue.state === 'closed') gh('issue', 'close', url, '--reason', 'completed');
  await wait(1500); // GitHub throttles accounts that create many issues quickly
}

console.log(`\n${apply ? 'Created' : 'Would create'} ${count} of ${backlog.length} issues.`);
if (!apply) console.log('Nothing was changed. Add --apply to create them.');
