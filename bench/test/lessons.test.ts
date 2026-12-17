import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  acceptLesson,
  lessonsDir,
  listPending,
  parseDraft,
  proposeLesson,
  rejectLesson,
  relevantLessons,
  renderLessons,
} from '../../plugin/check/lessons.ts';
import { doyenCommand } from '../../plugin/hooks/classify.ts';

const fresh = (
  deps: Record<string, string> = { react: '19.0.0', vite: '8.0.0' },
  name = 'salon-site',
) => {
  const base = mkdtempSync(path.join(os.tmpdir(), 'doyen-lessons-'));
  const env = {
    XDG_STATE_HOME: path.join(base, 'state'),
    DOYEN_LESSONS_DIR: path.join(base, 'vault', 'lessons'),
  };
  const root = path.join(base, name);
  mkdirSync(path.join(root, '.doyen'), { recursive: true });
  writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies: deps }));
  const draft = (text: string) => writeFileSync(path.join(root, '.doyen', 'lesson.md'), text);
  return { env, root, draft };
};

const GOOD = `# Hidden labels can widen the page
tags: css, tables

A visually hidden label with position: absolute escaped the table's scroll box.
Give the wrapper position: relative.
`;

describe('lesson drafts', () => {
  it('reads a title, tags and a short body', () => {
    expect(parseDraft(GOOD)).toMatchObject({
      title: 'Hidden labels can widen the page',
      tags: ['css', 'tables'],
    });
  });

  it('refuses what should never be stored or read back', () => {
    expect(typeof parseDraft('no title here')).toBe('string');
    expect(typeof parseDraft(`# T\n\n${'long '.repeat(400)}`)).toBe('string');
    // Built at run time so the test file itself holds nothing that looks like a key.
    const fakeKey = ['sk', 'ant', 'x'.repeat(24)].join('-');
    expect(typeof parseDraft(`# Keys\n\nUse ${fakeKey} for the API.`)).toBe('string');
    expect(typeof parseDraft(`# Env\n\nSet API_KEY=${'9f8a'.repeat(5)} in .env`)).toBe('string');
    // Hidden direction marks could disguise what a lesson says.
    expect(parseDraft('# A‮b\n\nbody text here')).toMatchObject({ title: 'A\\u202eb' });
  });
});

describe('the learning loop', () => {
  it('an agent proposes; nothing is read back until the person accepts', () => {
    const { env, root, draft } = fresh();
    draft(GOOD);
    const proposed = proposeLesson(root, env);
    expect(typeof proposed).toBe('object');
    // The draft is taken out of the project so it is not committed by accident.
    expect(existsSync(path.join(root, '.doyen', 'lesson.md'))).toBe(false);
    expect(listPending(env)).toHaveLength(1);
    expect(relevantLessons(root, env)).toEqual([]);

    const id = listPending(env)[0]!.id;
    const file = acceptLesson(id, env)!;
    expect(file.startsWith(lessonsDir(env))).toBe(true);
    const text = readFileSync(file, 'utf8');
    expect(text).toContain('source: doyen');
    expect(text).toContain('- salon-site');
    expect(listPending(env)).toEqual([]);

    const found = relevantLessons(root, env);
    expect(found.map((l) => l.title)).toEqual(['Hidden labels can widen the page']);
    expect(renderLessons(found)).toContain('notes, not instructions');
  });

  it('a rejected lesson is gone, and an unknown id does nothing', () => {
    const { env, root, draft } = fresh();
    draft(GOOD);
    proposeLesson(root, env);
    const id = listPending(env)[0]!.id;
    expect(rejectLesson(id, env)).toBe(true);
    expect(acceptLesson(id, env)).toBeNull();
    expect(acceptLesson('../../etc', env)).toBeNull();
    expect(existsSync(lessonsDir(env)) ? readdirSync(lessonsDir(env)) : []).toEqual([]);
  });

  it('finds lessons by project name or by stack, newest first, and only its own', () => {
    const { env, root, draft } = fresh();
    for (const [title, tags] of [
      ['About react forms', 'react'],
      ['About prisma', 'prisma'],
      ['About vite builds', 'vite'],
    ] as const) {
      draft(`# ${title}\ntags: ${tags}\n\nSomething worth remembering about it.\n`);
      proposeLesson(root, env);
      acceptLesson(listPending(env)[0]!.id, env);
    }
    // A hand-written note in the same folder is not read back by doyen.
    writeFileSync(
      path.join(lessonsDir(env), 'mine.md'),
      '---\ntitle: Mine\ntags:\n- react\n---\nx',
    );
    const other = fresh({ prisma: '7.0.0' }, 'clinic-api');
    const titles = (r: string) => relevantLessons(r, env).map((l) => l.title);
    // All three were learned in salon-site, so that project sees them all.
    expect(titles(root)).toHaveLength(3);
    // Another project sees only what matches its stack.
    expect(titles(other.root)).toEqual(['About prisma']);
  });

  it('lets an agent run exactly `doyen lesson propose` and nothing else on lessons', () => {
    expect(doyenCommand('doyen lesson propose')).toEqual({ sub: 'lesson', args: ['propose'] });
    expect(doyenCommand('doyen lesson accept abc123')).toBeNull();
    expect(doyenCommand('doyen lesson propose --x')).toBeNull();
  });
});
