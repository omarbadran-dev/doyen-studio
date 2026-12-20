import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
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

// Case-insensitive: on Windows and macOS `.ENV` and `Package.json` are the same files.
const ENV_FILE = /^\.env(\.[A-Za-z0-9_.-]+)?$/i;
const ENV_EXAMPLE = /^\.env(\.[\w-]+)*\.(example|sample|template)$/i;
const isEnvFile = (file: string) => {
  const base = path.basename(file.replace(/\\/g, '/'));
  return ENV_FILE.test(base) && !ENV_EXAMPLE.test(base);
};
const PUBLIC_SECRET =
  /\b(?:VITE_|NEXT_PUBLIC_|PUBLIC_|REACT_APP_)[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|PRIVATE|API_?KEY)[A-Z0-9_]*/;

const PUBLISH: [RegExp, string][] = [
  [/\bgit\s+push\b/, 'git push'],
  [/\b(?:npm|pnpm|yarn|bun)\s+publish\b/, 'publish'],
  [/\bvercel\b.*--prod\b/, 'vercel --prod'],
  [/\bvercel\s+deploy\b/, 'vercel deploy'],
  [/\bnetlify\s+deploy\b.*--prod\b/, 'netlify deploy --prod'],
  [/\b(?:wrangler|fly|flyctl|firebase)\s+(?:deploy|publish)\b/, 'deploy'],
  [/\bwrangler\s+pages\s+deploy\b/, 'wrangler pages deploy'],
  [/\bgh\s+release\b/, 'gh release'],
];
const MIGRATE: [RegExp, string][] = [
  [/\bprisma\s+migrate\s+(?:deploy|reset|dev)\b/, 'prisma migrate'],
  [/\bdrizzle-kit\s+migrate\b/, 'drizzle-kit migrate'],
  [/\bsupabase\s+migration\s+up\b/, 'supabase migration up'],
  [/\bprisma\s+db\s+push\b/, 'prisma db push'],
  [/\bdrizzle-kit\s+push\b/, 'drizzle-kit push'],
  [/\bsupabase\s+db\s+(?:push|reset)\b/, 'supabase db'],
];

/** Programs that only run the command after them. */
const WRAPPERS = /^(sudo|env|command|builtin|exec|time|nohup|nice|xargs|doas|stdbuf|timeout)$/;
const SHELLS = /^(bash|sh|zsh|dash|ksh|fish|pwsh|powershell|cmd)$/;
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

/**
 * The simple commands inside a shell line: split at `&&`, `||`, `;`, `|`, `&` and newlines, and
 * opened up where a command hides inside `$( )`, backticks, `( )` or `{ }`. Quotes are removed,
 * so `bash -c "npm install x"` is seen as the npm call it runs.
 */
export function segments(command: string): string[] {
  return command
    .replace(/\$\(|[`(){}]/g, '\n')
    .replace(/["']/g, ' ')
    .split(/&&|\|\||(?<![>&<0-9])&(?![>&])|[;|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The program's name alone: /usr/bin/npm and C:\\nodejs\\npm.cmd are both npm. */
const programName = (word: string) =>
  (word.replace(/\\/g, '/').split('/').pop() ?? '')
    .replace(/\.(exe|cmd|bat|ps1)$/i, '')
    .toLowerCase();

/** A wrapper's own flags and settings: `env -i X=1`, `timeout 30`, `sudo -u x`. */
const wrapperOption = (word: string) =>
  word.startsWith('-') || ASSIGNMENT.test(word) || /^\d+[smhd]?$/.test(word);

/** A segment's words with environment assignments, wrappers and shells peeled off the front. */
export function programWords(segment: string): string[] {
  // PowerShell's call operator: `& npm install x` runs npm.
  let words = segment.replace(/^&\s*/, '').split(/\s+/).filter(Boolean);
  for (let turn = 0; turn < 10 && words.length; turn++) {
    const first = programName(words[0] ?? '');
    if (ASSIGNMENT.test(words[0] ?? '')) words = words.slice(1);
    else if (WRAPPERS.test(first)) {
      words = words.slice(1);
      while (words[0] && wrapperOption(words[0])) {
        const flag = words.shift();
        if (flag === '-u' || flag === '-g') words.shift();
      }
    } else if (SHELLS.test(first)) {
      words = words.slice(1);
      while (words[0] && /^[-/]/.test(words[0])) words.shift();
    } else {
      words[0] = first;
      break;
    }
  }
  if (words[0] === 'git') {
    // git's global options come before the subcommand: -C <dir>, -c <name=value>, --git-dir=…
    const rest: string[] = [];
    for (let i = 1; i < words.length; i++) {
      const word = words[i] ?? '';
      if (rest.length === 0 && (word === '-C' || word === '-c')) i++;
      else if (rest.length > 0 || !word.startsWith('-')) rest.push(word);
    }
    words = ['git', ...rest];
  }
  return words;
}

const COPIES = /^(cp|mv|copy|move|copy-item|move-item|set-content|out-file|add-content|tee)$/;

/** An env file written from the shell: `echo KEY=1 > .env`, `cp x .env.local`, `tee .env`. */
function envFromShell(command: string): string | null {
  const flat = command.replace(/["']/g, ' ');
  for (const match of flat.matchAll(/(?:>>?|>\|)\s*([^\s;&|<>]+)/g)) {
    if (isEnvFile(match[1] ?? '')) return match[1] ?? null;
  }
  for (const segment of segments(command)) {
    const [tool, ...rest] = programWords(segment);
    if (!tool || !COPIES.test(tool)) continue;
    const found = rest.filter((word) => !word.startsWith('-')).find(isEnvFile);
    if (found) return found;
  }
  return null;
}

/** Doyen's own records: consent, approvals, gate settings, lessons. The agent never writes them. */
export function ownRecordDirs(env: NodeJS.ProcessEnv = process.env): string[] {
  const home = os.homedir();
  return [
    path.join(env.XDG_STATE_HOME || path.join(home, '.local', 'state'), 'doyen'),
    path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'doyen'),
    path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'doyen'),
  ].map((dir) => path.resolve(dir));
}

const OWN_RECORDS_TEXT =
  /(?:\.local[\\/](?:state|share)|\.config|XDG_(?:STATE|CONFIG|DATA)_HOME\}?)[\\/]doyen\b/i;

function touchesOwnRecords(command: string): boolean {
  const flat = command.replace(/\\/g, '/');
  return (
    OWN_RECORDS_TEXT.test(command) ||
    ownRecordDirs().some((dir) => flat.includes(dir.replace(/\\/g, '/')))
  );
}

function insideOwnRecords(file: string, root: string): boolean {
  const full = path.resolve(root, file).toLowerCase();
  return ownRecordDirs().some((dir) => {
    const d = dir.toLowerCase();
    return full === d || full.startsWith(d + path.sep);
  });
}

const ownRecords = (): Verdict => ({
  cls: 'A',
  reason:
    "Doyen: these are Doyen's own records (consent, approvals, checks and settings). " +
    'Only Doyen and the person change them; do not write them yourself.',
});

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
  if (touchesOwnRecords(command)) return ownRecords();
  const redirect = envFromShell(command);
  if (redirect) return verdict('S', `writes ${redirect} from the shell`);
  for (const segment of segments(command)) {
    if (/\bdoyen\b[^\n;&|]*\bdeps\s+(?:add|restore)\b/.test(segment)) {
      return verdict('D', "doyen deps changes the project's dependencies");
    }
    if (/\bdoyen\b[^\n;&|]*\brelease\b/.test(segment)) {
      return verdict('P', 'doyen release deploys the site');
    }
    const words = programWords(segment);
    const [tool] = words;
    if (!tool) continue;
    // The verb is the first word that is not a flag: `npm --save-dev install x`, `git -C . push`.
    const args = words.slice(1).filter((word) => !word.startsWith('-'));
    const verb = args[0];
    if (/^(npm|pnpm|yarn|bun)$/.test(tool)) {
      if (/^(install|i|add)$/.test(verb ?? '') && args.length > 1) {
        return verdict('D', `${tool} ${verb} <package>`);
      }
      // Scaffolders install a whole project's worth of packages.
      if (/^(create|init)$/.test(verb ?? '') && args.length > 1) {
        return verdict('D', `${tool} ${verb} <starter>`);
      }
      const setsDependency = args
        .slice(2)
        .some((arg) => /^(dev|optional|peer)?dependencies\./i.test(arg));
      if (verb === 'pkg' && args[1] === 'set' && setsDependency) {
        return verdict('D', `${tool} pkg set dependencies`);
      }
    }
    const runner = /^(npx|bunx|pnpx)$/.test(tool);
    if (
      runner ||
      ((tool === 'pnpm' || tool === 'yarn') && verb === 'dlx') ||
      (tool === 'npm' && (verb === 'exec' || verb === 'x'))
    ) {
      const name = (runner ? args[0] : args[1])?.replace(/(?!^)@[^/]*$/, '');
      if (name && /^[@a-z0-9][\w./@-]*$/i.test(name)) {
        const local =
          existsSync(path.join(root, 'node_modules', '.bin', name)) ||
          existsSync(path.join(root, 'node_modules', name));
        if (!local) return verdict('D', 'runs a package that is not installed in this project');
      }
    }
    // With and without flags, so `npm --registry=x publish` reads as `npm publish`.
    const lines = [words.join(' '), [tool, ...args].join(' ')];
    for (const [pattern, label] of PUBLISH)
      if (lines.some((l) => pattern.test(l))) return verdict('P', label);
    for (const [pattern, label] of MIGRATE)
      if (lines.some((l) => pattern.test(l))) return verdict('M', label);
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
  const base = path.basename(file.replace(/\\/g, '/'));
  if (insideOwnRecords(file, root)) return ownRecords();
  const edits = Array.isArray(input.edits) ? (input.edits as Record<string, unknown>[]) : [input];
  const added = edits.map((edit) => String(edit.content ?? edit.new_string ?? '')).join('\n');

  if (isEnvFile(base)) return verdict('S', 'an env file');
  if (PUBLIC_SECRET.test(added)) {
    return verdict('S', 'a secret-looking name with a prefix that ships it to the browser');
  }
  if (/(^|\/)migrations\//i.test(relativePath(root, path.resolve(root, file)))) {
    return verdict('M', 'a migration file');
  }
  if (base.toLowerCase() === 'package.json') {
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
    if (path.basename(file.replace(/\\/g, '/')).toLowerCase() === 'package.json') {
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
