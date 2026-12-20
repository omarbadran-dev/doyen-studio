import { readFileSync } from 'node:fs';
import path from 'node:path';

export interface HookInput {
  session_id?: string;
  cwd?: string;
  hook_event_name?: string;
  stop_hook_active?: boolean;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
}

export function readInput(): HookInput {
  try {
    return JSON.parse(readFileSync(0, 'utf8')) as HookInput;
  } catch {
    return {};
  }
}

export const projectRoot = (input: HookInput) =>
  path.resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());

/** Session ids become file names, so only a safe alphabet is kept. */
export const sessionKey = (input: HookInput) =>
  (input.session_id ?? 'unknown').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64) || 'unknown';

export const PLUGIN_ROOT = path.resolve(import.meta.dirname, '..');

/** Which agent ran the hook: Codex's hook file passes --agent=codex. */
export const AGENT: 'claude' | 'codex' = process.argv.includes('--agent=codex')
  ? 'codex'
  : 'claude';

// Claude Code on Windows has a PowerShell tool beside Bash.
const SHELL_TOOLS = new Set([
  'Bash',
  'PowerShell',
  'shell',
  'local_shell',
  'exec_command',
  'container.exec',
]);

/**
 * Whether a command for this call has to be written for PowerShell: Claude Code's PowerShell tool,
 * or Codex on Windows, which runs every command in PowerShell whatever it calls the tool.
 */
export const usesPowerShell = (input: HookInput) =>
  input.tool_name === 'PowerShell' || (AGENT === 'codex' && process.platform === 'win32');

/**
 * One shape for both agents' tool calls. Codex's shell arrives as Bash (or exec_command) and its
 * file edits as an apply_patch whose patch text is in tool_input.command.
 */
export function normalizeTool(input: HookInput): {
  tool: string;
  toolInput: Record<string, unknown>;
} {
  const name = input.tool_name ?? '';
  const toolInput = input.tool_input ?? {};
  if (SHELL_TOOLS.has(name)) {
    const command = Array.isArray(toolInput.command)
      ? toolInput.command.map(String).join(' ')
      : String(toolInput.command ?? toolInput.cmd ?? '');
    return { tool: 'Bash', toolInput: { ...toolInput, command } };
  }
  if (name === 'apply_patch') {
    const patch = toolInput.command ?? toolInput.patch ?? toolInput.input ?? '';
    return { tool: 'Patch', toolInput: { patch: String(patch) } };
  }
  return { tool: name, toolInput };
}

/**
 * A command made safe for a log line: values given to environment settings and to flags that
 * carry secrets are hidden, so `VERCEL_TOKEN=abc vercel --prod` is kept as `VERCEL_TOKEN=… vercel --prod`.
 */
export function redact(command: string): string {
  return command
    .replace(/\b([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g, '$1=…')
    .replace(
      /(--?[\w-]*(?:token|secret|password|passwd|pass|key|auth)[\w-]*)(\s+|=)(?!-)("[^"]*"|'[^']*'|\S+)/gi,
      '$1$2…',
    )
    .replace(/\b(?:gh[pousr]|github_pat|sk|xox[bp]|AKIA)[-_A-Za-z0-9]{12,}/g, '…');
}
