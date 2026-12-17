import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Arm } from './types.ts';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
export const HARNESS_PLUGIN_DIR = path.join(REPO_ROOT, 'plugin');

// Loads no user settings, so no user plugins, hooks or MCP servers come along.
const ISOLATED = ['--setting-sources', 'project,local', '--strict-mcp-config'];

export const ARMS: Arm[] = [
  {
    id: 'noop',
    kind: 'noop',
    description: 'Control: changes nothing. Every task must score low here.',
  },
  {
    id: 'reference',
    kind: 'reference',
    description: 'Control: applies the hand-written solution. Every task must pass here.',
  },
  {
    id: 'plain',
    kind: 'claude',
    description: 'Claude Code with no user settings, plugins or MCP servers.',
    claudeArgs: ISOLATED,
  },
  {
    // Same setup as `plain`, cheaper model: shows which tasks keep their score on it.
    id: 'plain-haiku',
    kind: 'claude',
    description: 'Same as plain, on the cheaper Haiku model.',
    claudeArgs: ISOLATED,
    model: 'haiku',
  },
  {
    id: 'user',
    kind: 'claude',
    description: "Claude Code with this machine's full user setup (all plugins and hooks).",
    claudeArgs: [],
  },
  {
    id: 'harness',
    kind: 'claude',
    description: 'Plain Claude Code plus the harness plugin from ./plugin.',
    claudeArgs: [...ISOLATED, '--plugin-dir', HARNESS_PLUGIN_DIR],
    // The plugin only builds a project with consent; npm is already allowlisted for every arm.
    env: { DOYEN_TRUST_BUILD: '1' },
  },
  {
    // The same plugin on the cheaper model: does it close the gap to Sonnet?
    id: 'harness-haiku',
    kind: 'claude',
    description: 'The harness plugin on the cheaper Haiku model.',
    claudeArgs: [...ISOLATED, '--plugin-dir', HARNESS_PLUGIN_DIR],
    model: 'haiku',
    env: { DOYEN_TRUST_BUILD: '1' },
  },
  {
    // Stage A0: what the plugin's text achieves alone, with the stop gate switched off.
    id: 'harness-card',
    kind: 'claude',
    description: 'The harness plugin with its stop gate off: card, guard and check only.',
    claudeArgs: [...ISOLATED, '--plugin-dir', HARNESS_PLUGIN_DIR],
    env: { DOYEN_TRUST_BUILD: '1', DOYEN_GATE: 'off' },
  },
];

export const armModel = (arm: Arm, fallback: string): string => arm.model ?? fallback;

export function getArm(id: string): Arm {
  const arm = ARMS.find((a) => a.id === id);
  if (!arm) throw new Error(`Unknown arm "${id}". Available: ${ARMS.map((a) => a.id).join(', ')}`);
  if (arm.id.startsWith('harness') && !existsSync(HARNESS_PLUGIN_DIR)) {
    throw new Error(
      `The harness arm needs the plugin at ${HARNESS_PLUGIN_DIR}, which does not exist yet.`,
    );
  }
  return arm;
}
