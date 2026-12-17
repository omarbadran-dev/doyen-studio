import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCheck } from '../check/main.ts';
import {
  buildScript,
  changedSince,
  fingerprint,
  git,
  hasBuildConsent,
  isRepo,
  readJson,
  sharedFiles,
  stateDir,
  writeJson,
  type Snapshot,
} from '../check/project.ts';
import { loadConfig } from '../check/config.ts';
import { exitCode, render } from '../check/report.ts';
import { AGENT, projectRoot, readInput, sessionKey } from './lib.ts';
import { recordEvent } from '../check/events.ts';

const CHECK_LIMIT_MS = 90_000;
const RELEVANT =
  /\.(html?|css|scss|sass|less|jsx?|tsx?|vue|svelte|astro)$|(^|\/)\.env[^/]*$|(^|\/)\.gitignore$/;
const ENV_LIKE = /(^|\/)\.env[^/]*$|(^|\/)\.gitignore$/;
const RULE =
  'Fix what your change caused or what the task asked for, then finish. List anything else in your final answer instead of fixing it.';

type Mode = 'off' | 'report' | 'once' | 'twice';

/** The project's own main pages (both languages, say), at most three to stay inside the time limit. */
const gatePages = (root: string) => {
  const pages = loadConfig(root).config.pages.slice(0, 3);
  return pages.length ? pages : ['/'];
};

/** How strict the gate is belongs to the user: environment, then their own config, never the project. */
function gateMode(env: NodeJS.ProcessEnv): Mode {
  const config = path.join(
    env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'),
    'doyen',
    'config.json',
  );
  const value = env.DOYEN_GATE ?? readJson<{ gate?: string }>(config)?.gate ?? 'once';
  return (['off', 'report', 'once', 'twice'] as const).find((mode) => mode === value) ?? 'once';
}

async function gate(): Promise<object | null> {
  const input = readInput();
  const root = projectRoot(input);
  const note = (type: 'gate-pass' | 'gate-block' | 'gate-skip', text: string) =>
    recordEvent({ type, agent: AGENT, session: sessionKey(input), project: root, text });
  const mode = gateMode(process.env);
  if (mode === 'off' || !isRepo(root)) return null;

  const sessionFile = path.join(stateDir(root), 'sessions', `${sessionKey(input)}.json`);
  const session = readJson<{ start: Snapshot; blocks: number }>(sessionFile) ?? {
    start: { head: git(root, ['rev-parse', 'HEAD']).trim(), dirty: {} },
    blocks: 0,
  };
  // Every setting has a fixed ceiling, so the gate cannot keep an agent spinning.
  const limit = mode === 'twice' ? 2 : 1;
  if (mode !== 'report' && session.blocks >= limit) return null;

  const change = changedSince(root, session.start);
  const relevant = change.files.filter((file) => RELEVANT.test(file));
  if (!relevant.length) return null;

  let text: string;
  let failed: boolean;
  const consent = hasBuildConsent(root);
  // Spec §3.2: several modest edits to a shared component are one significant change.
  // A session that touched files other modules import (or shared directories) is not small,
  // even when each edit was a few lines.
  const shared = sharedFiles(root, relevant);
  if (shared.length && change.lines <= 10 && change.files.length <= 2) {
    note(
      'gate-pass',
      `cumulative impact: ${shared.length} shared file${shared.length > 1 ? 's' : ''} touched (${shared.slice(0, 3).join(', ')}), so the full check runs even though the change is small`,
    );
  }
  const small =
    change.lines <= 10 &&
    change.files.length <= 2 &&
    !shared.length &&
    !relevant.some((file) => ENV_LIKE.test(file));
  const stored = readJson<{ fingerprint: string; code: number; text: string }>(
    path.join(stateDir(root), 'last-check.json'),
  );
  if (stored && stored.fingerprint === fingerprint(root)) {
    // The agent already ran the check on exactly this state: reuse it rather than pay twice.
    text = stored.text;
    failed = stored.code === 1;
  } else {
    // A small change only has to keep the project building; a larger one gets the full check.
    const buildOnly =
      small && consent && buildScript(root) !== null && existsSync(path.join(root, 'node_modules'));
    const result = await Promise.race([
      runCheck({
        root,
        staticOnly: !consent,
        paths: buildOnly ? [] : gatePages(root),
        env: process.env,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), CHECK_LIMIT_MS)),
    ]);
    if (!result) {
      note('gate-skip', `check did not finish in ${CHECK_LIMIT_MS / 1000} s: not measured`);
      return {
        systemMessage: `doyen-check did not finish in ${CHECK_LIMIT_MS / 1000} s: not measured.`,
      };
    }
    if (buildOnly) result.findings = result.findings.filter((finding) => finding.area === 'BUILD');
    text = render(result);
    failed = exitCode(result) === 1;
  }
  const headline = text.split('\n')[0]!.replace(/^doyen-check: /, '');
  if (!failed) {
    note('gate-pass', headline);
    return null;
  }
  note(mode === 'report' ? 'gate-pass' : 'gate-block', headline);
  if (mode === 'report') return { systemMessage: text };
  writeJson(sessionFile, { ...session, blocks: session.blocks + 1 });
  return { decision: 'block', reason: `${text}\n\n${RULE}` };
}

try {
  const output = await gate();
  if (output) console.log(JSON.stringify(output));
} catch {
  // A broken gate lets the agent stop: it must never trap a session.
}
// The browser and server are closed by now; exiting ends any timer still pending.
process.exit(0);
