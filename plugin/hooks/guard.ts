import path from 'node:path';
import { buildScript, hasBuildConsent, sha, stateDir, writeJson } from '../check/project.ts';
import {
  actionDetail,
  actionHash,
  consumeApproval,
  requestApproval,
  reviewable,
} from './approvals.ts';
import { hasReleaseConsent, releaseCommand } from '../check/release.ts';
import { classify, doyenBuilds, doyenCommand } from './classify.ts';
import { recordEvent } from '../check/events.ts';
import {
  AGENT,
  PLUGIN_ROOT,
  normalizeTool,
  projectRoot,
  readInput,
  redact,
  sessionKey,
  usesPowerShell,
  type HookInput,
} from './lib.ts';

// Who and what this call is about, for the event log: the first words only, never the whole command.
const context = { project: '', session: '', action: '' };

const decide = (
  permissionDecision: 'allow' | 'ask' | 'deny',
  reason: string,
  updatedInput?: object,
) => {
  recordEvent({
    type: permissionDecision,
    agent: AGENT,
    session: context.session,
    project: context.project,
    text: `${context.action} — ${reason.replace(/^Doyen: /, '').split('. ')[0]}`,
  });
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision,
        permissionDecisionReason: reason,
        ...(updatedInput ? { updatedInput } : {}),
      },
    }),
  );
};

/** doyen's own code as a command for the shell that will run it. */
function ownCommand(input: HookInput, script: string[], args: string[]): string {
  // Absolute paths, so it works whatever PATH or file modes the plugin landed with. Written with /,
  // which Windows shells read too.
  const words = [process.execPath, path.join(PLUGIN_ROOT, ...script)]
    .map((file) => file.split(path.sep).join('/'))
    .concat(args);
  if (usesPowerShell(input)) {
    // PowerShell runs a quoted path only after &, and keeps a quote (curly ones too) when doubled.
    return `& ${words.map((w) => `'${w.replace(/['\u2018-\u201b]/g, '$&$&')}'`).join(' ')}`;
  }
  return words.map((w) => `'${w.replace(/'/g, `'\\''`)}'`).join(' ');
}

try {
  const input = readInput();
  const root = projectRoot(input);
  const { tool, toolInput } = normalizeTool(input);
  context.project = root;
  context.session = sessionKey(input);
  context.action =
    tool === 'Bash'
      ? redact(String(toolInput.command ?? ''))
          .trim()
          .split(/\s+/)
          .slice(0, 3)
          .join(' ')
      : `${tool} ${path.basename(String(toolInput.file_path ?? (tool === 'Patch' ? 'patch' : '')))}`;
  const own = tool === 'Bash' ? doyenCommand(String(toolInput.command ?? '')) : null;
  const stagingArgv =
    tool === 'Bash' && String(toolInput.command ?? '').trim() === 'doyen release staging'
      ? releaseCommand(root, 'staging')
      : null;
  if (stagingArgv && hasReleaseConsent(root, stagingArgv)) {
    // The person consented to exactly this staging command (spec D-14): it may run at the end.
    const command = ownCommand(input, ['bin', 'doyen'], ['release', 'staging']);
    decide('allow', 'Doyen: the staging deploy the user consented to', { ...toolInput, command });
  } else if (own) {
    const command =
      own.sub === 'check'
        ? ownCommand(input, ['check', 'main.ts'], own.args)
        : ownCommand(input, ['bin', 'doyen'], [own.sub, ...own.args]);
    if (!doyenBuilds(own) || hasBuildConsent(root)) {
      decide('allow', 'Doyen: its own read-only check', { ...toolInput, command });
    } else if (AGENT === 'codex') {
      // Codex hooks cannot ask. Consent is given by the person, in their terminal.
      decide(
        'deny',
        'Doyen: this check builds the project with its own scripts, which the user has not approved yet. Ask them to run `doyen consent` in their own terminal, then run the same command again. Until then, `doyen check --static` checks what it can without building.',
      );
    } else {
      // Remembered so that consent is recorded only if exactly this command is approved and runs.
      writeJson(path.join(stateDir(root), 'pending-consent.json'), {
        command,
        script: sha(buildScript(root) ?? ''),
      });
      decide(
        'ask',
        "Doyen: this check will run the project's own build. Approving remembers that for this project until the build command changes.",
        { ...toolInput, command },
      );
    }
  } else {
    const verdict = classify(tool, toolInput, root);
    // The guard only ever adds a question; it never grants one of these classes by itself.
    if (verdict && verdict.cls === 'A') decide('deny', verdict.reason);
    else if (verdict && AGENT === 'codex') {
      // Codex treats "ask" as a failed hook and lets the call run, so the guard denies instead and
      // files a request the person can approve once, from their own terminal.
      const action = actionHash(tool, toolInput);
      const detail = actionDetail(tool, toolInput);
      if (consumeApproval(root, action)) {
        decide('allow', 'Doyen: approved by the user with doyen approve');
      } else if (!reviewable(detail)) {
        decide(
          'deny',
          'Doyen: this action is too long, or has too much blank space, for the user to review on one screen before approving. Split it into smaller, plainly written steps.',
        );
      } else {
        const summary =
          tool === 'Bash'
            ? String(toolInput.command ?? '').slice(0, 120)
            : `${tool} ${verdict.reason.split('(')[1]?.split(')')[0] ?? ''}`.trim();
        const request = requestApproval(root, action, verdict.cls, summary, detail);
        decide(
          'deny',
          verdict.reason.replace(
            "which needs the user's approval.",
            `which needs the user's approval. Ask them; if they agree, they run \`doyen approve ${request.id}\` in their own terminal, then you run exactly the same command again.`,
          ),
        );
      }
    } else if (verdict) decide('ask', verdict.reason);
  }
} catch {
  decide(
    'ask',
    'Doyen: the guard could not judge this action, so it is asking instead of guessing.',
  );
}
