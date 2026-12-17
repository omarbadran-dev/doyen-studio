import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findBrowser } from '../../plugin/check/cdp.ts';
import { npmLookup } from '../../plugin/check/deps.ts';
import { buildProject } from '../../plugin/check/main.ts';
import { findCommand, openCommand, runSync } from '../../plugin/check/platform.ts';
import { runRelease } from '../../plugin/check/release.ts';
import { binDir, install, installState, PACKAGE_ROOT } from '../../plugin/cli/install.ts';
import { underAgent, windowsReader, type WindowsProcess } from '../../plugin/hooks/presence.ts';

// What doyen does differently from one operating system to another. Tests that pass 'win32' in run
// everywhere; the ones that need a real Windows skip elsewhere.
const windows = process.platform === 'win32';
const temp = (prefix = 'doyen-os-') => mkdtempSync(path.join(os.tmpdir(), prefix));

/** The environment with PATH replaced, however Windows spells the variable. */
const withPath = (value: string): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH')),
  PATH: value,
});
const first = (dir: string) => withPath(`${dir}${path.delimiter}${process.env.PATH}`);

const script = (file: string, text: string) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text, { mode: 0o755 });
  return file;
};

describe('running other programs', () => {
  it('finds the .cmd a command runs on Windows, not the shell script beside it', () => {
    const dir = temp();
    script(path.join(dir, 'claude'), '#!/bin/sh\n');
    script(path.join(dir, 'claude.cmd'), '@echo off\r\n');
    const env = { Path: dir, PATHEXT: '.COM;.EXE;.BAT;.CMD' };
    expect(findCommand('claude', env, 'win32')).toBe(path.join(dir, 'claude.cmd'));
    expect(findCommand('codex', env, 'win32')).toBeNull();
  });

  it.skipIf(!windows)('passes every argument through a .cmd file unchanged', () => {
    // The folder names have characters cmd.exe treats specially, as "Program Files (x86)" does.
    // npm's own shim cannot live in a folder with & in its name, so that one gets a folder without.
    const dir = temp('doyen a&b (x) ');
    const npmDir = temp('doyen (x) ');
    for (const folder of [dir, npmDir]) {
      writeFileSync(
        path.join(folder, 'show.js'),
        'console.log(JSON.stringify(process.argv.slice(2)));\n',
      );
    }
    // The two ways a .cmd forwards its arguments: a plain one, and the shim npm writes.
    script(path.join(dir, 'plain.cmd'), '@echo off\r\nnode "%~dp0show.js" %*\r\n');
    script(
      path.join(npmDir, 'shim.cmd'),
      [
        '@ECHO off',
        'GOTO start',
        ':find_dp0',
        'SET dp0=%~dp0',
        'EXIT /b',
        ':start',
        'SETLOCAL',
        'CALL :find_dp0',
        'SET "_prog=node"',
        'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\show.js" %*',
        '',
      ].join('\r\n'),
    );
    const args = [
      'plain',
      'two words',
      'a&b',
      'x^y',
      'dayjs@^1.11',
      '>=2 <3',
      '(x)',
      '%PATH%',
      '!PATH!',
      'a;b,c',
      'C:\\folder with space\\',
      '',
      'say "hi"',
      // One quote on its own: badly escaped, the rest of this runs as a command.
      'a" & echo injected',
    ];
    for (const [name, folder] of [
      ['plain', dir],
      ['shim', npmDir],
    ] as const) {
      const out = runSync(name, args, { env: first(folder), encoding: 'utf8' });
      expect(JSON.parse(out.stdout)).toEqual(args);
    }
  });

  it.skipIf(!windows)('lets a .cmd file compare an argument with what was typed', () => {
    const dir = temp();
    script(
      path.join(dir, 'tool.cmd'),
      '@echo off\r\nif "%~1"=="--version" (echo 9.9.9) else (echo other)\r\n',
    );
    const out = runSync('tool', ['--version'], { env: first(dir), encoding: 'utf8' });
    expect(out.stdout.trim()).toBe('9.9.9');
  });

  it('reports a command that is not there as missing, without throwing', () => {
    const out = runSync('doyen-no-such-command', [], { env: withPath(temp()), encoding: 'utf8' });
    expect(out.error).toBeTruthy();
  });

  it('opens a file with what each system uses for that', () => {
    expect(openCommand('C:\\a\\report.html', 'win32')).toEqual([
      'explorer.exe',
      ['C:\\a\\report.html'],
    ]);
    expect(openCommand('/a/report.html', 'linux')).toEqual(['xdg-open', ['/a/report.html']]);
    expect(openCommand('/a/report.html', 'darwin')).toEqual(['open', ['/a/report.html']]);
  });
});

describe('finding a browser on Windows', () => {
  it('looks where Chrome installs itself, which is not on PATH', () => {
    const programs = temp();
    const chrome = script(path.join(programs, 'Google', 'Chrome', 'Application', 'chrome.exe'), '');
    expect(findBrowser({ ProgramFiles: programs, PATH: '' }, 'win32')).toBe(chrome);
  });

  it('uses Edge when there is no Chrome', () => {
    const x86 = temp();
    const edge = script(path.join(x86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), '');
    const env = { ProgramFiles: temp(), 'ProgramFiles(x86)': x86, PATH: '' };
    expect(findBrowser(env, 'win32')).toBe(edge);
  });
});

describe('doyen install cli', () => {
  // PATH is emptied, so nothing here can run npm or an agent's own installer.
  const sandbox = () => {
    const bin = temp();
    return { bin, env: { ...withPath(''), DOYEN_BIN_DIR: bin } };
  };
  const names = windows
    ? ['doyen', 'doyen.cmd', 'doyen-check', 'doyen-check.cmd']
    : ['doyen', 'doyen-check'];

  it('puts the commands in place, knows they are there, and removes exactly those', () => {
    const { bin, env } = sandbox();
    const present = () => names.filter((name) => existsSync(path.join(bin, name)));
    expect(install(['cli'], env)[0]?.ok).toBe(true);
    expect(present()).toEqual(names);
    expect(installState(env).cli).toBe(true);
    // Twice is harmless.
    expect(install(['cli'], env)[0]?.ok).toBe(true);
    expect(install(['cli'], env, true)[0]?.ok).toBe(true);
    expect(present()).toEqual([]);
    expect(installState(env).cli).toBe(false);
  });

  it('leaves a file that is not its own alone', () => {
    const { bin, env } = sandbox();
    const theirs = path.join(bin, windows ? 'doyen.cmd' : 'doyen');
    writeFileSync(theirs, 'something else\n');
    const [step] = install(['cli'], env);
    expect(step?.ok).toBe(false);
    expect(step?.text).toContain('left alone');
    install(['cli'], env, true);
    expect(readFileSync(theirs, 'utf8')).toBe('something else\n');
  });

  it('chooses a folder that is already on PATH on Windows', () => {
    const appData = temp();
    const npm = path.join(appData, 'npm');
    expect(binDir({ APPDATA: appData, Path: `C:\\Windows;${npm.toUpperCase()}\\` }, 'win32')).toBe(
      npm,
    );
    expect(binDir({ APPDATA: appData, Path: 'C:\\Windows', HOME: appData }, 'win32')).toBe(
      path.join(appData, '.local', 'bin'),
    );
  });

  const powershell = (command: string, env: NodeJS.ProcessEnv) =>
    spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', `${command}; exit $LASTEXITCODE`],
      { cwd: temp(), env, encoding: 'utf8', input: '' },
    );

  it.skipIf(!windows)('gives PowerShell a doyen command that passes its exit code on', () => {
    const { bin, env } = sandbox();
    install(['cli'], env);
    const help = powershell('doyen help', first(bin));
    expect(help.stdout).toContain('Usage: doyen <command>');
    expect(help.status).toBe(0);
    expect(powershell('doyen no-such-command', first(bin)).status).toBe(2);
    // The same through cmd.exe, as a script that calls doyen gets it.
    const viaCmd = runSync(path.join(bin, 'doyen.cmd'), ['no-such-command'], { encoding: 'utf8' });
    expect(viaCmd.status).toBe(2);
  });

  it.skipIf(!windows)('lets doyen uninstall delete the command it is running from', () => {
    const { bin, env } = sandbox();
    install(['cli'], env);
    const out = powershell('doyen uninstall cli', { ...first(bin), DOYEN_BIN_DIR: bin });
    expect(out.stderr).toBe('');
    expect(out.status).toBe(0);
    expect(existsSync(path.join(bin, 'doyen.cmd'))).toBe(false);
  });

  const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
  it.skipIf(!windows || !existsSync(gitBash))('gives Git Bash the same command', () => {
    const { bin, env } = sandbox();
    install(['cli'], env);
    const out = spawnSync(gitBash, ['-c', 'doyen help'], {
      cwd: temp(),
      env: first(bin),
      encoding: 'utf8',
    });
    expect(out.stdout).toContain('Usage: doyen <command>');
  });

  it.skipIf(!windows)('never runs a node.cmd lying in the folder it is called from', () => {
    const { bin, env } = sandbox();
    install(['cli'], env);
    const project = temp();
    script(path.join(project, 'node.cmd'), '@echo PLANTED\r\n');
    const out = runSync(path.join(bin, 'doyen.cmd'), ['help'], {
      cwd: project,
      env: process.env,
      encoding: 'utf8',
    });
    expect(out.stdout).not.toContain('PLANTED');
    expect(out.stdout).toContain('Usage: doyen <command>');
  });
});

describe('finding the agents', () => {
  /** Stand-ins for the agents' CLIs: they give a version, list doyen, and log their arguments. */
  const fakeAgents = () => {
    const dir = temp();
    for (const name of ['claude', 'codex']) {
      script(
        path.join(dir, name),
        `#!/bin/sh\necho "${name} $*" >> "${dir}/calls.log"\nif [ "$1" = "--version" ]; then echo "fake-${name} 9.9.9"; else echo "doyen@doyen-local"; fi\n`,
      );
      script(
        path.join(dir, `${name}.cmd`),
        `@echo off\r\necho ${name} %*>>"%~dp0calls.log"\r\nif "%~1"=="--version" (echo fake-${name} 9.9.9) else (echo doyen@doyen-local)\r\n`,
      );
    }
    return dir;
  };
  // PATH holds only the stand-ins: a bug here must never reach the real agents' settings.

  it('doctor sees Claude Code and Codex installed by npm', () => {
    const out = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'doyen'), 'doctor'], {
      env: { ...withPath(fakeAgents()), XDG_STATE_HOME: temp() },
      encoding: 'utf8',
    });
    expect(out.stdout).toMatch(/ok\s+Claude Code\s+fake-claude 9\.9\.9/);
    expect(out.stdout).toMatch(/ok\s+Codex\s+fake-codex 9\.9\.9/);
    expect(out.stdout).toMatch(/ok\s+Claude Code plugin\s+installed/);
  });

  it('installs the plugin into both', () => {
    const agents = fakeAgents();
    const steps = install(['claude', 'codex'], withPath(agents));
    expect(steps.map((s) => s.ok)).toEqual([true, true]);
    const calls = readFileSync(path.join(agents, 'calls.log'), 'utf8').replaceAll('"', '');
    expect(calls).toContain(`claude plugin marketplace add ${PACKAGE_ROOT}`);
    expect(calls).toContain('claude plugin install doyen@doyen-local');
    expect(calls).toContain(`codex plugin marketplace add ${PACKAGE_ROOT}`);
    expect(calls).toContain('codex plugin add doyen@doyen-local');
  });
});

describe('who is approving, on Windows', () => {
  const proc = (
    pid: number,
    ppid: number,
    name: string,
    command: string,
    started = pid,
  ): WindowsProcess => ({ pid, ppid, name, command, started });
  const above = (pid: number, ...table: WindowsProcess[]) =>
    underAgent(
      {},
      pid,
      windowsReader(() => table),
    );

  it('finds Claude Code above a command typed in its PowerShell', () => {
    expect(
      above(
        40,
        proc(40, 30, 'powershell.exe', 'powershell.exe -NoProfile'),
        proc(30, 20, 'cmd.exe', 'C:\\Windows\\System32\\cmd.exe /d /s /c "powershell"'),
        proc(20, 10, 'claude.exe', '"C:\\Users\\Sam\\claude-code\\2.1\\claude.exe" --verbose'),
        proc(10, 1, 'explorer.exe', 'C:\\Windows\\Explorer.EXE'),
      ),
    ).toContain('agent process');
  });

  it('finds Codex, whether npm started it with node or it runs as its own program', () => {
    expect(
      above(
        30,
        proc(30, 20, 'cmd.exe', 'cmd.exe /c doyen approve abc123'),
        proc(
          20,
          10,
          'node.exe',
          '"C:\\Program Files\\nodejs\\node.exe" "C:\\Users\\u\\AppData\\Roaming\\npm\\node_modules\\@openai\\codex\\bin\\codex.js" exec',
        ),
      ),
    ).toContain('agent process');
    expect(above(30, proc(30, 1, 'Codex.exe', 'codex.exe exec'))).toContain('agent process');
  });

  it('lets the person approve from their own terminal', () => {
    expect(
      above(
        40,
        proc(40, 30, 'powershell.exe', 'powershell.exe'),
        proc(30, 10, 'WindowsTerminal.exe', '"C:\\Program Files\\WindowsApps\\WT\\wt.exe"'),
        proc(10, 1, 'explorer.exe', 'C:\\Windows\\Explorer.EXE'),
      ),
    ).toBeNull();
  });

  it('does not follow a parent number that a newer process has taken over', () => {
    // Windows keeps a dead parent's number on the child, and later hands that number out again.
    expect(
      above(
        40,
        proc(40, 30, 'powershell.exe', 'powershell.exe', 400),
        proc(30, 1, 'claude.exe', 'claude.exe', 900),
      ),
    ).toBeNull();
  });

  it.skipIf(!windows)('reads the real process table', () => {
    const me = windowsReader()(process.pid);
    expect(me?.ppid).toBe(process.ppid);
    expect(me?.name).toContain('node');
  });
});

describe('running the project’s own tools', () => {
  const project = (build: string, config?: object) => {
    const root = temp();
    writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { build } }));
    mkdirSync(path.join(root, 'node_modules'));
    if (config) script(path.join(root, '.doyen', 'project.json'), JSON.stringify(config));
    return root;
  };

  it('builds with npm', async () => {
    const root = project('node build.js');
    writeFileSync(
      path.join(root, 'build.js'),
      "require('fs').mkdirSync('dist'); require('fs').writeFileSync('dist/index.html', 'ok');\n",
    );
    expect(await buildProject(root, process.env)).toMatchObject({ ok: true });
    expect(existsSync(path.join(root, 'dist', 'index.html'))).toBe(true);
  }, 60_000);

  it('stops a build that runs past its limit, with everything it started', async () => {
    const root = project('node wait.js', { buildTimeoutSec: 10 });
    writeFileSync(path.join(root, 'wait.js'), 'setTimeout(() => {}, 120000);\n');
    const started = Date.now();
    const result = await buildProject(root, process.env);
    expect(result.ok).toBe(false);
    expect(result.tail).toContain('build stopped after 10 s');
    expect(Date.now() - started).toBeLessThan(25_000);
  }, 60_000);

  it('runs a deploy command that is a script on PATH', () => {
    const dir = temp();
    script(path.join(dir, 'fake-deploy'), '#!/bin/sh\necho "live at https://example.test/app"\n');
    script(path.join(dir, 'fake-deploy.cmd'), '@echo live at https://example.test/app\r\n');
    expect(runRelease(temp(), ['fake-deploy'], first(dir))).toMatchObject({
      ok: true,
      url: 'https://example.test/app',
    });
  });

  it('asks the registry through npm', () => {
    const dir = temp();
    writeFileSync(
      path.join(dir, 'view.js'),
      "console.log(JSON.stringify({ name: 'dayjs', version: '1.11.13', license: 'MIT' }));\n",
    );
    script(path.join(dir, 'npm'), `#!/bin/sh\nexec node "${dir}/view.js"\n`);
    script(path.join(dir, 'npm.cmd'), '@node "%~dp0view.js"\r\n');
    const before = process.env.PATH;
    process.env.PATH = `${dir}${path.delimiter}${before}`;
    try {
      expect(npmLookup('dayjs', '^1', temp())).toMatchObject({ version: '1.11.13' });
    } finally {
      process.env.PATH = before;
    }
  });
});
