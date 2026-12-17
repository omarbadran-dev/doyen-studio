import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runSync } from '../check/platform.ts';

/**
 * The optional ArtCraft apps. Doyen works fully without them; with them, agents can design screens
 * (FigCraft) and motion (EffectCraft) through each app's own MCP server, run headless from its
 * Flatpak. Installing is the person's choice, made in their own terminal.
 */
export const REMOTE = { name: 'artcraft-oci', url: 'oci+https://getartcraft.com' };

export const APPS = {
  figcraft: {
    id: 'ai.storyteller.figcraft',
    cli: 'figcraft-cli',
    what: 'design screens and components before coding; exports PNG/SVG and design tokens',
  },
  effectcraft: {
    id: 'ai.storyteller.effectcraft',
    cli: 'effectcraft-cli',
    what: 'motion for apps and sites; exports Lottie, WebM with transparency, MP4',
  },
} as const;
export type CraftApp = keyof typeof APPS;

export interface CraftStatus {
  app: CraftApp;
  installed: string | null;
  claude: boolean;
  codex: boolean;
}

const run = (cmd: string, args: string[]) =>
  runSync(cmd, args, { encoding: 'utf8', timeout: 30_000 });
const has = (cmd: string) => !run(cmd, ['--version']).error;

/** The argv that starts an app's MCP server: headless, so no window and no live sharing. */
export const mcpArgv = (app: CraftApp) => [
  'flatpak',
  'run',
  `--command=${APPS[app].cli}`,
  APPS[app].id,
  'mcp',
];

function installedVersion(app: CraftApp): string | null {
  const out = run('flatpak', ['info', '--user', APPS[app].id]);
  if (out.status !== 0) return null;
  return /^\s*Version:\s*(\S+)/m.exec(out.stdout)?.[1] ?? 'installed';
}

// Read the agents' settings files directly: asking their CLIs would start every MCP server.
function claudeHas(app: CraftApp, home: string): boolean {
  try {
    const config = JSON.parse(readFileSync(path.join(home, '.claude.json'), 'utf8'));
    return !!config.mcpServers?.[app];
  } catch {
    return false;
  }
}

function codexHas(app: CraftApp, home: string): boolean {
  const file = path.join(home, '.codex', 'config.toml');
  return (
    existsSync(file) &&
    new RegExp(`^\\[mcp_servers\\.${app}\\]`, 'm').test(readFileSync(file, 'utf8'))
  );
}

export function craftStatus(home = os.homedir()): CraftStatus[] {
  return (Object.keys(APPS) as CraftApp[]).map((app) => ({
    app,
    installed: has('flatpak') ? installedVersion(app) : null,
    claude: claudeHas(app, home),
    codex: codexHas(app, home),
  }));
}

export function renderStatus(list: CraftStatus[]): string {
  const lines = ['Craft apps (optional — Doyen works without them)', ''];
  for (const s of list) {
    const agents = [s.claude && 'Claude Code', s.codex && 'Codex'].filter(Boolean).join(' and ');
    lines.push(
      `  ${s.app.padEnd(12)} ${s.installed ? `installed ${s.installed}` : 'not installed'}${agents ? ` · connected to ${agents}` : s.installed ? ' · not connected' : ''}`,
      `  ${''.padEnd(12)} ${APPS[s.app].what}`,
    );
  }
  lines.push(
    '',
    '  doyen craft install <app>   install it (if needed) and connect it to your agents',
  );
  lines.push('  doyen craft remove <app>    disconnect it from your agents (the app stays)');
  return lines.join('\n');
}

export interface Step {
  why: string;
  argv: string[];
}

/** Exactly what install will run, so the person can read it before saying yes. */
export function installPlan(app: CraftApp, status: CraftStatus): Step[] {
  const steps: Step[] = [];
  const remotes = run('flatpak', ['remotes', '--user', '--columns=name']).stdout ?? '';
  if (!remotes.split('\n').some((r) => r.trim() === REMOTE.name)) {
    steps.push({
      why: 'add the ArtCraft app repository (once)',
      argv: ['flatpak', 'remote-add', '--user', '--if-not-exists', REMOTE.name, REMOTE.url],
    });
  }
  if (!status.installed) {
    steps.push({
      why: `install ${app}`,
      argv: ['flatpak', 'install', '--user', '-y', REMOTE.name, APPS[app].id],
    });
  }
  if (!status.claude && has('claude')) {
    steps.push({
      why: 'connect it to Claude Code',
      argv: ['claude', 'mcp', 'add', '--scope', 'user', app, '--', ...mcpArgv(app)],
    });
  }
  if (!status.codex && has('codex')) {
    steps.push({
      why: 'connect it to Codex',
      argv: ['codex', 'mcp', 'add', app, '--', ...mcpArgv(app)],
    });
  }
  return steps;
}

export function removePlan(app: CraftApp, status: CraftStatus): Step[] {
  const steps: Step[] = [];
  if (status.claude) {
    steps.push({
      why: 'disconnect it from Claude Code',
      argv: ['claude', 'mcp', 'remove', '--scope', 'user', app],
    });
  }
  if (status.codex)
    steps.push({ why: 'disconnect it from Codex', argv: ['codex', 'mcp', 'remove', app] });
  return steps;
}

/** Runs the steps in order with their output shown; stops at the first failure. */
export function runSteps(steps: Step[]): boolean {
  for (const step of steps) {
    console.log(`\n→ ${step.why}`);
    const out = runSync(step.argv[0]!, step.argv.slice(1), {
      encoding: 'utf8',
      stdio: 'inherit',
      timeout: 600_000,
    });
    if (out.status !== 0) {
      console.error(`Stopped: "${step.why}" did not succeed. Nothing after it was run.`);
      return false;
    }
  }
  return true;
}
