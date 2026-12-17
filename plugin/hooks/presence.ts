import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Approving must come from the person, not from an agent that reached the approval prompt through
 * an obfuscated command or a pseudo-terminal. The guard's command patterns catch the plain cases;
 * this catches the rest that run under the agent: any ancestor process that is Claude Code or Codex.
 *
 * Limits, stated plainly: an agent that runs arbitrary shell as the same user can detach from its
 * own process tree (setsid, a systemd-run unit) or write the approval file itself. For Codex the
 * boundary against that is its sandbox, which cannot write outside the workspace, where approvals
 * are kept. This check is defence in depth, not the boundary.
 */
const AGENT_PROCESS = /^(?:claude|codex)$|[/@]codex\b|claude-code|@anthropic-ai\/claude/;

interface Proc {
  ppid: number;
  name: string;
}

function readProc(pid: number): Proc | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    // The name sits in parentheses and may itself contain spaces or parentheses.
    const close = stat.lastIndexOf(')');
    const ppid = Number(stat.slice(close + 2).split(' ')[1]);
    const comm = stat.slice(stat.indexOf('(') + 1, close);
    const cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').slice(0, 3).join(' ');
    return { ppid, name: `${comm} ${cmd}` };
  } catch {
    try {
      const out = execFileSync('ps', ['-o', 'ppid=,command=', '-p', String(pid)], {
        encoding: 'utf8',
      }).trim();
      const [ppid, ...rest] = out.split(/\s+/);
      return { ppid: Number(ppid), name: rest.slice(0, 3).join(' ') };
    } catch {
      return null;
    }
  }
}

/** One process as Windows reports it. */
export interface WindowsProcess {
  pid: number;
  ppid: number;
  /** The program's file name, such as `node.exe`. */
  name: string;
  /** Null for a process this user may not look into. */
  command: string | null;
  /** When it started, in milliseconds. */
  started: number;
}

/** Windows has no /proc, so this asks PowerShell for the whole process table at once. */
function listWindowsProcesses(): WindowsProcess[] {
  const powershell = path.join(
    process.env.SystemRoot ?? 'C:\\Windows',
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe',
  );
  const script = `[Console]::OutputEncoding = [Text.Encoding]::UTF8
    Get-CimInstance Win32_Process | ForEach-Object {
      [pscustomobject]@{
        pid = $_.ProcessId
        ppid = $_.ParentProcessId
        name = $_.Name
        command = $_.CommandLine
        started = if ($_.CreationDate) { [long]($_.CreationDate.ToFileTimeUtc() / 10000) } else { 0 }
      }
    } | ConvertTo-Json -Compress`;
  try {
    const out = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: 20_000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return JSON.parse(out) as WindowsProcess[];
  } catch {
    return [];
  }
}

/**
 * The program and the start of its command line, spelled the way the pattern above expects:
 * forward slashes, lower case (Windows ignores case), no .exe or .cmd.
 */
function windowsName({ name, command }: WindowsProcess): string {
  const words = [name, ...(command?.match(/"[^"]*"|[^\s"]+/g) ?? []).slice(0, 3)];
  return words
    .map((word) =>
      word
        .replace(/"/g, '')
        .replace(/\\/g, '/')
        .toLowerCase()
        .replace(/\.(exe|cmd|bat)$/, ''),
    )
    .join(' ');
}

export function windowsReader(
  list: () => WindowsProcess[] = listWindowsProcesses,
): (pid: number) => Proc | null {
  let table: Map<number, WindowsProcess> | undefined;
  return (pid) => {
    table ??= new Map(list().map((p) => [p.pid, p]));
    const found = table.get(pid);
    if (!found) return null;
    // Windows leaves a dead parent's number on its children and later gives it to a new process,
    // so a "parent" that started after its child is somebody else.
    const parent = table.get(found.ppid);
    const ppid = parent && parent.started <= found.started ? parent.pid : 0;
    return { ppid, name: windowsName(found) };
  };
}

/** Why this process looks like it runs under an agent, or null when it does not. */
export function underAgent(
  env: NodeJS.ProcessEnv = process.env,
  pid = process.ppid,
  read: (pid: number) => Proc | null = process.platform === 'win32' ? windowsReader() : readProc,
): string | null {
  if (env.CLAUDECODE) return 'it runs inside a Claude Code session';
  for (let depth = 0; pid > 1 && depth < 64; depth++) {
    const proc = read(pid);
    if (!proc) break;
    const words = proc.name.split(/\s+/);
    if (words.some((w) => AGENT_PROCESS.test(w.split('/').pop() ?? '') || AGENT_PROCESS.test(w))) {
      return `it runs under an agent process (${words[0]})`;
    }
    pid = proc.ppid;
  }
  return null;
}

export const PRESENCE_HINT =
  'Approve from your own terminal window, not from inside an agent session (or its ! shell).';
