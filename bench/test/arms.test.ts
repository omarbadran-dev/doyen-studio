import { describe, expect, it } from 'vitest';
import { ARMS, armModel, getArm } from '../src/arms.ts';

describe('arms', () => {
  it('runs plain on whatever model the command line asks for', () => {
    expect(armModel(getArm('plain'), 'sonnet')).toBe('sonnet');
    expect(armModel(getArm('plain'), 'opus')).toBe('opus');
  });

  it('pins plain-haiku to haiku whatever the command line says', () => {
    expect(armModel(getArm('plain-haiku'), 'sonnet')).toBe('haiku');
  });

  it('changes nothing but the model between plain and plain-haiku', () => {
    expect(getArm('plain-haiku').claudeArgs).toEqual(getArm('plain').claudeArgs);
    expect(getArm('plain-haiku').kind).toBe(getArm('plain').kind);
  });

  it('never puts the model in claudeArgs, where it would fight the runner flag', () => {
    for (const arm of ARMS) expect(arm.claudeArgs ?? []).not.toContain('--model');
  });
});
