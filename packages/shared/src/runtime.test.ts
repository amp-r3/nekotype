import { describe, it, expect } from 'vitest';
import { ESLint } from 'eslint';
import { isObject, isSettings, readSettings } from './runtime';

describe('shared/runtime guards', () => {
  it('isObject accepts plain objects only', () => {
    expect(isObject({})).toBe(true);
    expect(isObject(null)).toBe(false);
    expect(isObject([])).toBe(false);
    expect(isObject('x')).toBe(false);
  });

  describe('isSettings', () => {
    const valid = {
      learn: { strictness: 'learner', track: 'hiragana', voice: 'calm' },
      updatedAt: 0,
    };
    const withLearn = (patch: Record<string, unknown>): unknown => ({
      ...valid,
      learn: { ...valid.learn, ...patch },
    });

    it('accepts the spec shape', () => {
      expect(isSettings(valid)).toBe(true);
    });

    it('rejects a document with a typing block or any other key', () => {
      const typing = { script: 'both', content: 'words' };
      expect(isSettings({ ...valid, typing })).toBe(false);
      expect(isSettings({ ...valid, extra: 1 })).toBe(false);
    });

    it('rejects the target answer time of earlier versions (ADR 115) and any other key', () => {
      expect(isSettings(withLearn({ targetMs: 1500 }))).toBe(false);
      expect(isSettings(withLearn({ extra: true }))).toBe(false);
    });

    it('rejects the sound of format 6, beside a voice or in its place (ADR 143)', () => {
      expect(isSettings(withLearn({ sound: true }))).toBe(false);
      const learn = { strictness: 'learner', track: 'hiragana', sound: true };
      expect(isSettings({ ...valid, learn })).toBe(false);
    });

    it('checks the learning fields and updatedAt', () => {
      expect(isSettings(withLearn({ track: 'both' }))).toBe(false);
      expect(isSettings(withLearn({ strictness: 'x' }))).toBe(false);
      expect(isSettings(withLearn({ voice: 'loud' }))).toBe(false);
      expect(isSettings({ ...valid, updatedAt: '0' })).toBe(false);
      expect(isSettings({ updatedAt: 0 })).toBe(false);
      expect(isSettings({ learn: valid.learn })).toBe(false);
    });
  });

  describe('readSettings', () => {
    const current = {
      learn: { strictness: 'ime', track: 'katakana', voice: 'male' },
      updatedAt: 42,
    };
    const legacy = (patch: Record<string, unknown> = {}): unknown => ({
      ...current,
      learn: { ...current.learn, targetMs: 2000, ...patch },
    });

    it('returns a current document as it is', () => {
      expect(readSettings(current)).toBe(current);
    });

    it('drops the target answer time of earlier versions (ADR 115), whatever its value', () => {
      expect(readSettings(legacy())).toEqual(current);
      expect(readSettings(legacy({ targetMs: 'x' }))).toEqual(current);
      expect(isSettings(legacy())).toBe(false);
    });

    it('drops the sound of format 6 and gives a document without a voice the default', () => {
      const learn = { strictness: 'ime', track: 'katakana' };
      const read = { learn: { ...learn, voice: 'calm' }, updatedAt: 42 };
      expect(readSettings({ learn: { ...learn, sound: false }, updatedAt: 42 })).toEqual(read);
      expect(
        readSettings({ learn: { ...learn, sound: true, targetMs: 1500 }, updatedAt: 42 }),
      ).toEqual(read);
      expect(readSettings({ learn, updatedAt: 42 })).toEqual(read);
      // A voice chosen stays, and one that does not exist is not replaced in silence.
      expect(readSettings(legacy({ sound: true }))).toEqual(current);
      expect(readSettings(legacy({ voice: 'loud' }))).toBeNull();
    });

    it('rejects anything else that is not a current document', () => {
      expect(readSettings(legacy({ extra: 1 }))).toBeNull();
      expect(readSettings(legacy({ track: 'both' }))).toBeNull();
      expect(readSettings({ ...current, learn: { ...current.learn, extra: 1 } })).toBeNull();
      const learn = { ...current.learn, targetMs: 2000 };
      expect(readSettings({ ...current, learn, typing: {} })).toBeNull();
      expect(readSettings(null)).toBeNull();
      expect(readSettings({ updatedAt: 0 })).toBeNull();
    });
  });
});

describe('shared/runtime import restrictions', { timeout: 20000 }, () => {
  // This rule reads no types, and the types take most of the time of a lint.
  const eslint = new ESLint({
    overrideConfig: { languageOptions: { parserOptions: { projectService: false } } },
    ruleFilter: ({ ruleId }) => ruleId.startsWith('no-restricted-'),
  });

  it('rejects importing valibot or schemas', async () => {
    const [result] = await eslint.lintText(
      "import { object } from 'valibot';\nimport { s } from './schemas';\nexport const x = [object, s];\n",
      { filePath: 'src/runtime.ts' },
    );
    const hits = (result?.messages ?? []).filter((m) => m.ruleId === 'no-restricted-imports');
    expect(hits.length).toBe(2);
  });
});
