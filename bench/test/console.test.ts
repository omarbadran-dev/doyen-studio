import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { recordEvent } from '../../plugin/check/events.ts';
import { stateDir } from '../../plugin/check/project.ts';
import {
  grantApproval,
  listApprovals,
  rejectApproval,
  requestApproval,
} from '../../plugin/hooks/approvals.ts';
import { renderSnapshot, sessionsOf, snapshot } from '../../plugin/console/data.ts';
import { underAgent } from '../../plugin/hooks/presence.ts';

const fresh = () => {
  const env = {
    ...process.env,
    XDG_STATE_HOME: mkdtempSync(path.join(os.tmpdir(), 'doyen-state-')),
  };
  const project = mkdtempSync(path.join(os.tmpdir(), 'doyen-proj-'));
  return { env, project };
};

describe('console data', () => {
  it('groups events into sessions with their asks, denies and gate', () => {
    const base = { agent: 'claude', project: '/p', text: '' };
    const sessions = sessionsOf([
      { ...base, t: 1, type: 'session', session: 's1' },
      { ...base, t: 2, type: 'deny', session: 's1' },
      { ...base, t: 3, type: 'ask', session: 's1' },
      { ...base, t: 4, type: 'gate-block', session: 's1' },
      { ...base, t: 5, type: 'session', session: 's2', agent: 'codex' },
    ]);
    expect(sessions.map((s) => s.key)).toEqual(['codex:s2', 'claude:s1']);
    expect(sessions[1]).toMatchObject({ asks: 1, denies: 1, gate: 'blocked', started: 1, last: 4 });
  });

  it('finds pending approvals in projects the hooks have seen, and drops closed ones', () => {
    const { env, project } = fresh();
    recordEvent({ type: 'deny', agent: 'codex', session: 's', project, text: 'rm -rf' }, env);
    const a = requestApproval(project, 'h1', 'D', 'rm -rf dist', 'rm -rf dist', env);
    const b = requestApproval(project, 'h2', 'P', 'git push', 'git push', env);
    expect(
      snapshot(env)
        .approvals.map((x) => x.id)
        .sort(),
    ).toEqual([a.id, b.id].sort());

    expect(rejectApproval(project, a.id, env)?.rejected).toBe(true);
    // A rejected request can no longer be approved.
    expect(grantApproval(project, a.id, env)).toBeNull();
    expect(snapshot(env).approvals.map((x) => x.id)).toEqual([b.id]);
    expect(listApprovals(project, env).find((x) => x.id === a.id)?.used).toBeTruthy();
  });

  it('shows the latest check and audit report per project', () => {
    const { env, project } = fresh();
    recordEvent({ type: 'check', agent: 'claude', session: 's', project, text: 'check' }, env);
    const dir = stateDir(project, env);
    writeFileSync(
      path.join(dir, 'last-check.json'),
      JSON.stringify({ code: 1, text: '1 problem' }),
    );
    mkdirSync(path.join(dir, 'audits', 'a1'), { recursive: true });
    writeFileSync(path.join(dir, 'audits', 'a1', 'report.html'), '<html></html>');
    const checks = snapshot(env).checks[0]!;
    expect(checks.check).toMatchObject({ code: 1, text: '1 problem' });
    expect(checks.audit?.report).toBe(path.join(dir, 'audits', 'a1', 'report.html'));
    expect(renderSnapshot(snapshot(env))).toContain('check problems');
  });

  it('prints the plain picture when not in a terminal', () => {
    const { env } = fresh();
    const bin = path.join(import.meta.dirname, '..', '..', 'plugin', 'bin', 'doyen');
    const out = spawnSync(process.execPath, [bin, 'console'], { env, encoding: 'utf8' });
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('Doyen console');
    expect(out.stdout).toContain('Waiting for approval (0)');
  });
});

describe('who is approving', () => {
  const tree = (procs: Record<number, [number, string]>) => (pid: number) =>
    procs[pid] ? { ppid: procs[pid]![0], name: procs[pid]![1] } : null;

  it('finds an agent anywhere above, however the command was written', () => {
    const read = tree({
      40: [30, 'script script -qc sh'],
      30: [20, 'bash /usr/bin/bash -c eval'],
      20: [10, 'node node /home/u/.npm/bin/codex exec'],
      10: [1, 'bash /usr/bin/bash'],
    });
    expect(underAgent({}, 40, read)).toContain('agent process');
    expect(
      underAgent({}, 99, tree({ 99: [10, 'claude claude --resume'], 10: [1, 'foot'] })),
    ).toBeTruthy();
    expect(underAgent({ CLAUDECODE: '1' }, 1, read)).toContain('Claude Code');
  });

  it('lets the person approve from their own terminal', () => {
    const read = tree({
      50: [40, 'bash /usr/bin/bash'],
      40: [1, 'foot foot --working-directory=/x'],
    });
    expect(underAgent({}, 50, read)).toBeNull();
    // A project folder or file that merely mentions an agent is not an agent.
    expect(underAgent({}, 60, tree({ 60: [1, 'vim vim notes-about-codex.md'] }))).toBeNull();
  });

  it('refuses to approve from inside this agent session', () => {
    const { env, project } = fresh();
    const a = requestApproval(project, 'h9', 'D', 'rm -rf dist', 'rm -rf dist', env);
    const bin = path.join(import.meta.dirname, '..', '..', 'plugin', 'bin', 'doyen');
    const out = spawnSync(process.execPath, [bin, 'approve', a.id], {
      cwd: project,
      env,
      encoding: 'utf8',
      input: 'y\n',
    });
    expect(out.status).not.toBe(0);
    expect(listApprovals(project, env)[0]?.approved).toBeUndefined();
  });
});
