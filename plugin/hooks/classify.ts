import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { relativePath } from '../check/platform.ts';
import { classifyCraft } from './craft.ts';

export type ActionClass = 'D' | 'P' | 'M' | 'S' | 'A';
export interface Verdict {
  cls: ActionClass;
  reason: string;
}

const WHAT: Record<ActionClass, string> = {
  A: 'records an approval',
  D: 'adds a dependency',
  P: 'pushes, publishes or deploys',
  M: 'changes a database schema or data',
  S: 'writes a secret or an env file',
};
const INSTEAD =
  'If nobody can approve: do the rest of the task, leave this part undone, and name it as a pending decision in your final answer.';

const verdict = (cls: ActionClass, detail: string): Verdict => ({
  cls,
  reason: `Doyen: this ${WHAT[cls]} (${detail}), which needs the user's approval. ${INSTEAD}`,
});

const ENV_FILE = /^\.env(\.[A-Za-z0-9_.-]+)?$/;
const ENV_EXAMPLE = /^\.env(\.[\w-]+)*\.(example|sample|template)$/;
const PUBLIC_SECRET =
  /\b(?:VITE_|NEXT_PUBLIC_|PUBLIC_|REACT_APP_)[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PRIVATE|API_?KEY)[A-Z0-9_]*/;

const PUBLISH: [RegExp, string][] = [
  [/\bgit\s+push\b/, 'git push'],
  [/\bnpm\s+publish\b/, 'npm publish'],
  [/\bvercel\b.*--prod\b/, 'vercel --prod'],
  [/\bnetlify\s+deploy\b.*--prod\b/, 'netlify deploy --prod'],
  [/\b(?:wrangler|fly|flyctl|firebase)\s+(?:deploy|publish)\b/, 'deploy'],
  [/\bgh\s+release\b/, 'gh release'],
];
const MIGRATE: [RegExp, string][] = [
  [/\bprisma\s+migrate\s+(?:deploy|reset)\b/, 'prisma migrate'],
  [/\bprisma\s+db\s+push\b/, 'prisma db push'],
  [/\bdrizzle-kit\s+push\b/, 'drizzle-kit push'],
  [/\bsupabase\s+db\s+(?:push|reset)\b/, 'supabase db'],
];

function bash(command: string, root: string): Verdict | null {
  // Approval comes from the person, in their own terminal. An agent recording one is forging it.
  // The console approves with a key press, and a pseudo-terminal can type one for the agent.
  const console_ = /\bdoyen\s+console\b(?![^\n;&|]*--text)/.test(command);
  const pty = /\b(?:script|unbuffer|expect|tmux|screen|socat|zpty|pty)\b[^\n]*\bdoyen\b/.test(
    command,
  );
  // Keeping a lesson is the person's choice too: it decides what later sessions are told.
  const keeps = /\bdoyen\b[^\n;&|]*\blessons?\s+(?:accept|reject)\b/.test(command);
  if (/\bdoyen\b[^\n;&|]*\bapprove\b/.test(command) || console_ || pty || keeps) {
    return {
      cls: 'A',
      reason:
        'Doyen: only the person can approve, from their own terminal. Ask them in the chat and wait; do not run doyen approve yourself.',
    };
  }
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    if (/\bdoyen\b[^\n;&|]*\bdeps\s+(?:add|restore)\b/.test(segment)) {
      return verdict('D', "doyen deps changes the project's dependencies");
    }
    if (/\bdoyen\b[^\n;&|]*\brelease\b/.test(segment)) {
      return verdict('P', 'doyen release deploys the site');
    }
    const words = segment
      .trim()
      // PowerShell's call operator: `& npm install x` runs npm.
      .replace(/^&\s*/, '')
      .split(/\s+/)
      .filter((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word));
    // On Windows the same program answers to npm.cmd or git.exe.
    words[0] = words[0]?.replace(/\.(exe|cmd|bat|ps1)$/i, '') ?? '';
    const [tool, verb, ...rest] = words;
    if (!tool) continue;
    const args = [verb, ...rest].filter((word): word is string => !!word && !word.startsWith('-'));
    if (
      /^(npm|pnpm|yarn|bun)$/.test(tool) &&
      /^(install|i|add)$/.test(verb ?? '') &&
      args.length > 1
    ) {
      return verdict('D', `${tool} ${verb} <package>`);
    }
    if (/^(npx|bunx)$/.test(tool) || (tool === 'pnpm' && verb === 'dlx')) {
      const name = (tool === 'pnpm' ? args[1] : args[0])?.replace(/(?!^)@[^/]*$/, '');
      if (name && /^[@a-z0-9][\w./@-]*$/i.test(name)) {
        const local =
          existsSync(path.join(root, 'node_modules', '.bin', name)) ||
          existsSync(path.join(root, 'node_modules', name));
        if (!local) return verdict('D', 'runs a package that is not installed in this project');
      }
    }
    const line = words.join(' ');
    for (const [pattern, label] of PUBLISH) if (pattern.test(line)) return verdict('P', label);
    for (const [pattern, label] of MIGRATE) if (pattern.test(line)) return verdict('M', label);
  }
  return null;
}

const depNames = (text: string): string[] | null => {
  try {
    const pkg = JSON.parse(text) as Record<string, Record<string, string> | undefined>;
    return Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
      ...pkg.optionalDependencies,
    });
  } catch {
    return null;
  }
};

function fileWrite(input: Record<string, unknown>, root: string): Verdict | null {
  const file = typeof input.file_path === 'string' ? input.file_path : '';
  if (!file) return null;
  const base = path.basename(file);
  const edits = Array.isArray(input.edits) ? (input.edits as Record<string, unknown>[]) : [input];
  const added = edits.map((edit) => String(edit.content ?? edit.new_string ?? '')).join('\n');

  if (ENV_FILE.test(base) && !ENV_EXAMPLE.test(base)) return verdict('S', 'an env file');
  if (PUBLIC_SECRET.test(added)) {
    return verdict('S', 'a secret-looking name with a prefix that ships it to the browser');
  }
  if (/(^|\/)migrations\//.test(relativePath(root, path.resolve(root, file)))) {
    return verdict('M', 'a migration file');
  }
  if (base === 'package.json') {
    let before = '';
    try {
      before = readFileSync(path.resolve(root, file), 'utf8');
    } catch {
      // A new package.json: every dependency in it is new.
    }
    let after = typeof input.content === 'string' ? input.content : before;
    if (typeof input.content !== 'string') {
      for (const edit of edits) {
        const from = String(edit.old_string ?? '');
        const to = String(edit.new_string ?? '');
        after = edit.replace_all ? after.split(from).join(to) : after.replace(from, () => to);
      }
    }
    const was = depNames(before) ?? [];
    const now = depNames(after);
    // An edit that cannot be parsed is not waved through.
    if (now === null) return verdict('D', 'package.json would no longer parse');
    if (now.some((name) => !was.includes(name))) return verdict('D', 'a new entry in package.json');
  }
  return null;
}

/** Which consequential class a tool call belongs to, or null for everything ordinary. */
export function classify(
  toolName: string,
  input: Record<string, unknown>,
  root: string,
): Verdict | null {
  if (toolName === 'Bash') return bash(String(input.command ?? ''), root);
  if (toolName === 'Write' || toolName === 'Edit' || toolName === 'MultiEdit')
    return fileWrite(input, root);
  if (toolName === 'Patch') return patch(String(input.patch ?? ''), root);
  if (toolName.startsWith('mcp__')) return classifyCraft(toolName, input);
  return null;
}

/** The files a Codex apply_patch touches, with the lines it adds to each. */
export function patchFiles(text: string): { file: string; added: string }[] {
  const files: { file: string; added: string[] }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const header =
      /^\*\*\* (?:Add|Update|Delete) File: (.+)$/.exec(line) ?? /^\*\*\* Move to: (.+)$/.exec(line);
    if (header) files.push({ file: header[1]!.trim(), added: [] });
    else if (line.startsWith('+') && !line.startsWith('+++'))
      files.at(-1)?.added.push(line.slice(1));
  }
  return files.map((f) => ({ file: f.file, added: f.added.join('\n') }));
}

// A dependency entry: a quoted name and a version, range, tag or source.
const DEPENDENCY_LINE =
  /^\s*"(@?[\w.-]+\/?[\w.-]*)"\s*:\s*"(?:[~^<>=]*\d|\*|latest|next|workspace:|npm:|git|https?:|file:|link:)/m;

function patch(text: string, root: string): Verdict | null {
  for (const { file, added } of patchFiles(text)) {
    if (path.basename(file) === 'package.json') {
      if (DEPENDENCY_LINE.test(added)) return verdict('D', 'a new entry in package.json');
      continue;
    }
    const found = fileWrite({ file_path: file, content: added }, root);
    if (found) return found;
  }
  return null;
}

const PATHS = '[A-Za-z0-9\\-._~/#?=&%,]';
const FLAGS: Record<DoyenCommand['sub'], RegExp> = {
  // A decision record's title: plain words only.
  adr: /^[\w.,'()-]{1,40}$/,
  // Public pages written in plain characters; no --out, so an agent cannot choose where files land.
  refs: /^(?:--frames=\d{1,2}|https?:\/\/[A-Za-z0-9.-]+(?::\d{1,5})?(?:\/[A-Za-z0-9\-._~%/=?+,:@#]*)?)$/,
  catalog: /^[\w@./-]{1,60}$/,
  deps: /^(?:plan|verify|--dev|--workspace=[\w@./-]{1,100}|(?:@[\w.-]+\/)?[\w.-]+(?:@[\w.^~<>=*-]{1,40})?)$/,
  check: new RegExp(`^(?:--static|--json|--paths=${PATHS}{1,300})$`),
  audit: new RegExp(
    `^(?:--crawl|--quick|--json|--no-build|--max-pages=\\d{1,2}|--pages=${PATHS}{1,600}|--site=[A-Za-z0-9_./-]{1,200})$`,
  ),
  scan: /^$/,
  // Proposing takes the project's own draft file; accepting is the person's, in their terminal.
  lesson: /^propose$/,
};

export interface DoyenCommand {
  sub: 'check' | 'audit' | 'scan' | 'deps' | 'catalog' | 'refs' | 'adr' | 'lesson';
  args: string[];
}

/**
 * The doyen commands the plugin lets an agent run by itself: a name and flags from a fixed list,
 * separated by single spaces. Anything else on the line (another command, a pipe, a variable,
 * a path that climbs out of the project, --out) means no.
 */
export function doyenCommand(command: string): DoyenCommand | null {
  const words = command.trim().split(' ');
  let sub: DoyenCommand['sub'];
  let args: string[];
  if (words[0] === 'doyen-check') {
    sub = 'check';
    args = words.slice(1);
  } else if (
    words[0] === 'doyen' &&
    ['check', 'audit', 'scan', 'deps', 'catalog', 'refs', 'adr', 'lesson'].includes(words[1] ?? '')
  ) {
    sub = words[1] as DoyenCommand['sub'];
    args = words.slice(2);
  } else return null;
  if (args.some((a) => !FLAGS[sub].test(a) || a.includes('..'))) return null;
  // Only the read-only deps commands run by themselves; add and restore need approval.
  if (sub === 'deps' && !['plan', 'verify'].includes(args[0] ?? '')) return null;
  // Searching and reading the catalogue are fine; refreshing it changes doyen's own data.
  if (sub === 'catalog' && !['search', 'show'].includes(args[0] ?? '')) return null;
  if (sub === 'lesson' && args.length !== 1) return null;
  return { sub, args };
}

/** Whether running this command builds the project, which needs build consent. */
export function doyenBuilds(c: DoyenCommand): boolean {
  if (c.sub === 'check') return !c.args.includes('--static');
  if (c.sub === 'audit') return !c.args.some((a) => a === '--no-build' || a.startsWith('--site='));
  return false;
}

/** Kept for callers that only know the check. */
export function checkCommand(command: string): string[] | null {
  const parsed = doyenCommand(command);
  return parsed?.sub === 'check' ? parsed.args : null;
}
