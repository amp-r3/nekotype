import type { ReadonlySignal } from '@preact/signals';
import { signal } from '@preact/signals';
import type { Strictness } from '@nekotype/engine';
import type { LearnTrack } from './types';
import type { ValidSettings } from '@/shared/lib';
import type { ChangeChannel, Clock, Db, Voice } from '@/shared/lib';
import {
  DEFAULT_VOICE,
  changeChannel,
  defaultClock,
  readSettings,
  reportWriteFailure,
} from '@/shared/lib';

const SETTINGS_STORE = 'settings';
const SETTINGS_KEY = 'current';

const _learnStrictness = signal<Strictness>('learner');
const _learnTrack = signal<LearnTrack>('hiragana');
const _learnVoice = signal<Voice>(DEFAULT_VOICE);
const _updatedAt = signal<number>(0);
const _settingsReady = signal<boolean>(false);

export const learnStrictness: ReadonlySignal<Strictness> = _learnStrictness;
export const learnTrack: ReadonlySignal<LearnTrack> = _learnTrack;
/** The voice of the sounds (P10). */
export const learnVoice: ReadonlySignal<Voice> = _learnVoice;
/** True once the settings have been read from the database (or defaults were taken). */
export const settingsReady: ReadonlySignal<boolean> = _settingsReady;

let boundDb: Db | null = null;
let boundClock: Clock = defaultClock;
let boundChannel: ChangeChannel = { post() {}, listen() {} };
let listeningTo: ChangeChannel | null = null;

function snapshot(): ValidSettings {
  return {
    learn: {
      strictness: _learnStrictness.value,
      track: _learnTrack.value,
      voice: _learnVoice.value,
    },
    updatedAt: _updatedAt.value,
  };
}

function applyDefaults(): void {
  _learnStrictness.value = 'learner';
  _learnTrack.value = 'hiragana';
  _learnVoice.value = DEFAULT_VOICE;
  _updatedAt.value = 0;
}

/**
 * Each change is written at once, never inside a keystroke handler: settings change on clicks. A
 * transaction started in `pagehide` may not commit before the page unloads, so nothing waits for it.
 */
function persist(): void {
  _updatedAt.value = boundClock.now();
  const db = boundDb;
  if (!db) return;
  db.put(SETTINGS_STORE, SETTINGS_KEY, snapshot())
    .then(() => {
      boundChannel.post();
    })
    .catch(() => {
      // The write failed (quota, a closed connection): the setting holds for this page load.
      reportWriteFailure();
    });
}

function apply(saved: ValidSettings): void {
  _learnStrictness.value = saved.learn.strictness;
  _learnTrack.value = saved.learn.track;
  _learnVoice.value = saved.learn.voice;
  _updatedAt.value = saved.updatedAt;
}

// Another tab wrote the document: take it. Sign-out deletes it: the defaults return (Q3).
async function reread(): Promise<void> {
  try {
    if (boundDb === null) return;
    const saved = await boundDb.get(SETTINGS_STORE, SETTINGS_KEY);
    const read = readSettings(saved);
    if (read !== null) apply(read);
    else if (saved === undefined) applyDefaults();
  } catch {
    // Unreadable: this tab's settings stand.
  }
}

/**
 * Reads the settings from the `settings` store; a document of an earlier version is read by
 * `readSettings`, any other invalid value is replaced by the defaults (ADR 061).
 * Resolves once `settingsReady` is true. Never rejects.
 */
export async function initSettings(
  db: Promise<Db>,
  clock: Clock = defaultClock,
  channel: ChangeChannel = changeChannel('nekotype:settings'),
): Promise<void> {
  boundClock = clock;
  boundChannel = channel;
  if (listeningTo !== channel) {
    listeningTo = channel;
    channel.listen(() => {
      void reread();
    });
  }
  applyDefaults();
  try {
    const opened = await db;
    boundDb = opened;
    const read = readSettings(await opened.get(SETTINGS_STORE, SETTINGS_KEY));
    if (read !== null) apply(read);
  } catch {
    // Unreadable: the defaults stand.
  }
  _settingsReady.value = true;
}

export function setLearnStrictness(strictness: Strictness): void {
  _learnStrictness.value = strictness;
  persist();
}

export function setLearnVoice(voice: Voice): void {
  _learnVoice.value = voice;
  persist();
}

export function setTrack(track: LearnTrack): void {
  _learnTrack.value = track;
  persist();
}
