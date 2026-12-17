import { spawn } from 'node:child_process';

/**
 * Runs Claude Code as itself in this terminal: its own screen, its own sign-in. This is how a
 * Claude plan is used, because Anthropic does not clearly allow a plan behind another app's own
 * screens. Doyen only starts it, in the right folder, and waits.
 */
export function runClaudeItself(
  dir: string,
  extra: string[] = [],
  o: { program?: string; before?: string[] } = {},
): Promise<number> {
  const program = o.program ?? 'claude';
  const args = [...(o.before ?? []), ...extra];
  // npm installs the program as a .cmd script on Windows, which only cmd.exe can start.
  const viaCmd = process.platform === 'win32' && !/\.exe$/i.test(program);
  return new Promise((resolve) => {
    const child = viaCmd
      ? spawn('cmd.exe', ['/d', '/s', '/c', program, ...args], { cwd: dir, stdio: 'inherit' })
      : spawn(program, args, { cwd: dir, stdio: 'inherit' });
    child.on('error', (error) => {
      console.error(
        `doyen: could not start Claude Code: ${error.message}\nIs it installed? npm install -g @anthropic-ai/claude-code`,
      );
      resolve(1);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
}
