import path from 'node:path';
import { isRepo, snapshot, stateDir, writeJson } from '../check/project.ts';
import { CARD, projectLine } from './card.ts';
import { relevantLessons, renderLessons } from '../check/lessons.ts';
import { recordEvent } from '../check/events.ts';
import { AGENT, projectRoot, readInput, sessionKey } from './lib.ts';

const input = readInput();
const root = projectRoot(input);
let context = CARD;
try {
  const line = projectLine(root);
  if (line) context += `\n${line}`;
  // Only lessons the person accepted; an agent's proposal never reaches here by itself.
  const lessons = renderLessons(relevantLessons(root));
  if (lessons) context += `\n${lessons}`;
  // What was already modified is remembered, so the stop gate judges only this session's changes.
  if (isRepo(root)) {
    writeJson(path.join(stateDir(root), 'sessions', `${sessionKey(input)}.json`), {
      start: snapshot(root),
      blocks: 0,
    });
  }
} catch {
  // The card alone is still useful; a failed summary must not break the session.
}
recordEvent({
  type: 'session',
  agent: AGENT,
  session: sessionKey(input),
  project: root,
  text: `session started in ${path.basename(root)}`,
});
console.log(
  JSON.stringify({
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context },
  }),
);
