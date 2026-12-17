#!/usr/bin/env node
// The progress ring: one formula, used by the app and the command line.
//   node studio/progress.mjs            the planned backlog in studio/issues.json
//   node studio/progress.mjs --github   this repository's issues and pull requests (needs gh)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** A big piece of work counts three times, a human check twice, anything else once. */
export const weightOf = (labels) =>
  labels.includes('major') ? 3 : labels.includes('check') ? 2 : 1;

/**
 * @param issues   {number?: number, state: 'open' | 'closed', labels: string[]}[]
 * @param inReview numbers of open issues that an open pull request closes; they count half
 */
export function progress(issues, inReview = new Set()) {
  let done = 0;
  let total = 0;
  const tasks = { done: 0, total: 0 };
  const checks = { done: 0, total: 0 };
  for (const issue of issues) {
    const weight = weightOf(issue.labels);
    const closed = issue.state === 'closed';
    total += weight;
    done += closed ? weight : inReview.has(issue.number) ? weight / 2 : 0;
    const group = issue.labels.includes('check') ? checks : tasks;
    group.total += 1;
    if (closed) group.done += 1;
  }
  // Rounded down, so 100 appears only when every issue, checks included, is closed.
  return { percent: total ? Math.floor((100 * done) / total) : 0, tasks, checks };
}

function fromGitHub() {
  const gh = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
  const issues = gh(['issue', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,state,stateReason,labels'])
    .filter((i) => i.stateReason !== 'NOT_PLANNED')
    .map((i) => ({ number: i.number, state: i.state.toLowerCase(), labels: i.labels.map((l) => l.name) }));
  const pulls = gh(['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'closingIssuesReferences']);
  const inReview = new Set(pulls.flatMap((p) => p.closingIssuesReferences.map((r) => r.number)));
  return { issues, inReview };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { issues, inReview } = process.argv.includes('--github')
    ? fromGitHub()
    : { issues: JSON.parse(readFileSync(new URL('./issues.json', import.meta.url), 'utf8')), inReview: new Set() };
  const p = progress(issues, inReview);
  console.log(`${p.percent}% — tasks ${p.tasks.done}/${p.tasks.total}, human checks ${p.checks.done}/${p.checks.total}`);
  console.log(p.percent === 100 ? 'Ready to launch once the release check passes.' : 'Not ready to launch.');
}
