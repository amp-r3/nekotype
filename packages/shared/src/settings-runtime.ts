import type { ValidSettings, Voice } from './types';
import { isObject } from './object';

/** The voice of a learner who has chosen none. */
export const DEFAULT_VOICE: Voice = 'calm';

function isLearnSettings(value: unknown): value is ValidSettings['learn'] {
  if (!isObject(value)) return false;
  const strictness = value['strictness'];
  if (strictness !== 'learner' && strictness !== 'ime') return false;
  const track = value['track'];
  if (track !== 'hiragana' && track !== 'katakana') return false;
  if (Object.keys(value).length !== 3) return false;
  return value['voice'] === 'calm' || value['voice'] === 'male';
}

/**
 * Strict: a document with any other key (the `typing` block of earlier versions, `learn.targetMs`
 * before ADR 115 or `learn.sound` before ADR 143) is not valid.
 */
export function isSettings(value: unknown): value is ValidSettings {
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes('learn') || !keys.includes('updatedAt')) return false;
  const updatedAt = value['updatedAt'];
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return false;
  return isLearnSettings(value['learn']);
}

/**
 * A stored or received settings document in the current form, or null. An earlier one may carry
 * `learn.targetMs` (before ADR 115) and `learn.sound` (before ADR 143), and has no `learn.voice`: the
 * reader drops the first two, whatever their value, gives it the default voice and keeps the rest.
 * So a device's settings, an outbox batch and a pulled page of an earlier version stay readable.
 */
export function readSettings(value: unknown): ValidSettings | null {
  if (isSettings(value)) return value;
  if (!isObject(value)) return null;
  const learn = value['learn'];
  if (!isObject(learn)) return null;
  const current: Record<string, unknown> = { ...value, learn: currentLearn(learn) };
  return isSettings(current) ? current : null;
}

function currentLearn(learn: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = { voice: DEFAULT_VOICE, ...learn };
  delete copy['targetMs'];
  delete copy['sound'];
  return copy;
}
