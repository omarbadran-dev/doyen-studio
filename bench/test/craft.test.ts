import { describe, expect, it } from 'vitest';
import { classifyCraft, craftCommands } from '../../plugin/hooks/craft.ts';

const fig = (tool: string) => `mcp__figcraft__${tool}`;
const fx = (tool: string) => `mcp__effectcraft__${tool}`;

describe('craft apps guard', () => {
  it('reads command ids from single calls and from every batch step', () => {
    expect(craftCommands({ command: 'collab.share', params: {} })).toEqual(['collab.share']);
    expect(craftCommands({ id: 'library.install' })).toEqual(['library.install']);
    expect(
      craftCommands({ commands: [{ command: 'node.create' }, { id: 'collab.host' }] }),
    ).toEqual(['node.create', 'collab.host']);
    expect(
      craftCommands({ steps: [{ command: 'comp.new' }, { id: 'effect.plugins.install' }] }),
    ).toEqual(['comp.new', 'effect.plugins.install']);
  });

  it('asks before anything leaves the machine or brings in outside code', () => {
    expect(classifyCraft(fig('run_command'), { command: 'collab.share' })?.cls).toBe('P');
    expect(classifyCraft(fig('run_command'), { command: 'library.publishToServer' })?.cls).toBe(
      'P',
    );
    expect(classifyCraft(fig('run_command'), { command: 'pref.publishServer' })?.cls).toBe('P');
    expect(classifyCraft(fig('run_command'), { command: 'plugin.directory.install' })?.cls).toBe(
      'D',
    );
    expect(classifyCraft(fig('run_command'), { command: 'font.download', params: {} })?.cls).toBe(
      'D',
    );
    expect(classifyCraft(fx('execute_command'), { command: 'library.install' })?.cls).toBe('D');
    expect(classifyCraft(fx('command_run'), { id: 'roto.model.download' })?.cls).toBe('D');
    expect(
      classifyCraft(fx('run_script'), { code: "app.executeCommand('library.install', {id: 'x'})" })
        ?.cls,
    ).toBe('D');
    // Hidden inside a batch of harmless steps.
    expect(
      classifyCraft(fig('batch'), {
        commands: [{ command: 'node.create' }, { command: 'collab.host' }],
      })?.cls,
    ).toBe('P');
  });

  it('lets design and motion work through', () => {
    for (const command of [
      'node.create',
      'file.export',
      'codeConnect.set',
      'contentFill.generate',
    ]) {
      expect(classifyCraft(fig('run_command'), { command })).toBeNull();
    }
    expect(classifyCraft(fig('create_node'), { type: 'frame' })).toBeNull();
    expect(classifyCraft(fx('render_frame'), {})).toBeNull();
    expect(classifyCraft(fx('run_script'), { code: 'app.project' })).toBeNull();
    // Other MCP servers are not this module's business.
    expect(classifyCraft('mcp__other__run_command', { command: 'collab.share' })).toBeNull();
  });
});
