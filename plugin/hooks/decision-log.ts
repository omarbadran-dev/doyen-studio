import { appendFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { buildScript, readJson, recordBuildConsent, sha, stateDir } from '../check/project.ts';
import { classify } from './classify.ts';
import { AGENT, normalizeTool, projectRoot, readInput, redact, sessionKey } from './lib.ts';
import { recordEvent } from '../check/events.ts';

// This hook runs after a tool call went through. If the guard asked about it, it was approved.
try {
  const input = readInput();
  const root = projectRoot(input);
  const { tool, toolInput } = normalizeTool(input);
  const command = String(toolInput.command ?? '');
  const pendingFile = path.join(stateDir(root), 'pending-consent.json');
  const pending = readJson<{ command: string; script: string }>(pendingFile);
  if (pending) {
    // One use only. Consent is recorded when the command the guard asked about is the one that
    // ran, and the build script is still the one the user was shown.
    rmSync(pendingFile, { force: true });
    if (
      tool === 'Bash' &&
      command === pending.command &&
      pending.script === sha(buildScript(root) ?? '')
    ) {
      recordBuildConsent(root);
    }
  }
  const verdict = classify(tool, toolInput, root);
  if (verdict) {
    // Class, tool and a short redacted summary only: no file contents and no values.
    const summary =
      tool === 'Bash'
        ? redact(command).trim().split(/\s+/).slice(0, 3).join(' ')
        : path.basename(String(toolInput.file_path ?? (tool === 'Patch' ? 'patch' : '')));
    const line = [
      new Date().toISOString(),
      sessionKey(input),
      verdict.cls,
      tool,
      summary.replace(/[^\w ./@=…-]/g, '').slice(0, 60),
    ];
    recordEvent({
      type: 'approved',
      agent: AGENT,
      session: sessionKey(input),
      project: root,
      text: `ran ${line[4]} (class ${verdict.cls}), approved`,
    });
    appendFileSync(path.join(stateDir(root), 'decisions.log'), `${line.join('\t')}\n`, {
      mode: 0o600,
    });
  }
} catch {
  // A log that cannot be written must not disturb the session.
}
