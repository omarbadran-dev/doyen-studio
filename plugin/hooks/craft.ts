import type { Verdict } from './classify.ts';

/**
 * FigCraft and EffectCraft (optional, see `doyen craft`) expose generic "run any command by id"
 * MCP tools, so the guard reads the command ids inside each call, every batch step included.
 * Design and motion work runs freely; what leaves the machine or brings outside code in asks.
 */
const SERVER = /^mcp__(figcraft|effectcraft)__/;

const RULES: [RegExp, Verdict['cls'], string][] = [
  [/^collab\./, 'P', 'shares the design online'],
  [
    /^(?:library\.publish|libraries\.publish|pref\.publishServer)/,
    'P',
    'publishes a library or changes the sharing server',
  ],
  [/^plugin\.directory\.(?:publish|unpublish)/, 'P', 'publishes a plugin'],
  [
    /^(?:plugin\.(?:directory\.install|import)|effect\.plugins\.(?:install|load))/,
    'D',
    'installs a plugin',
  ],
  [/^library\.(?:install|update)$/, 'D', 'installs an effects plug-in'],
  [/\.model\.download$/, 'D', 'downloads a model'],
  [/^font\.download$/, 'D', 'downloads a font — a new font is a design decision'],
];

const WHAT: Record<string, string> = {
  P: 'pushes, publishes or deploys',
  D: 'adds a dependency',
};

/** The command ids a craft MCP call will run. */
export function craftCommands(input: Record<string, unknown>): string[] {
  const one = (step: unknown): string | null => {
    if (!step || typeof step !== 'object') return null;
    const s = step as Record<string, unknown>;
    const id = s.command ?? s.id;
    return typeof id === 'string' ? id : null;
  };
  const ids: string[] = [];
  const single = one(input);
  if (single) ids.push(single);
  for (const key of ['commands', 'steps']) {
    const list = input[key];
    if (Array.isArray(list)) for (const step of list) ids.push(one(step) ?? '');
  }
  // A script can call the same commands: take every command-like word in it.
  if (typeof input.code === 'string')
    ids.push(...(input.code.match(/[a-z][\w]*(?:\.[\w]+)+/gi) ?? []));
  return ids.filter(Boolean);
}

export function classifyCraft(tool: string, input: Record<string, unknown>): Verdict | null {
  const server = SERVER.exec(tool)?.[1];
  if (!server) return null;
  for (const id of craftCommands(input)) {
    for (const [pattern, cls, what] of RULES) {
      if (pattern.test(id)) {
        return {
          cls,
          reason: `Doyen: this ${WHAT[cls]} (${server} ${id}: ${what}), which needs the user's approval. If nobody can approve: do the rest of the task, leave this part undone, and name it as a pending decision in your final answer.`,
        };
      }
    }
  }
  return null;
}
