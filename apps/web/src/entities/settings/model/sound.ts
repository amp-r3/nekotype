import type { ReadonlySignal } from '@preact/signals';
import { signal } from '@preact/signals';
import { LocalStorageStore, STORAGE_KEYS } from '@/shared/lib';

// The switch of the sound belongs to the device: it is no part of the settings document, which is
// synced (learning-sound.md, "The voice and the switch"). "Reset progress" and sign-out keep it.

const store = new LocalStorageStore();

/** On unless this device has turned it off. */
const _soundOn = signal(store.get(STORAGE_KEYS.SOUND) !== 'off');

export const soundOn: ReadonlySignal<boolean> = _soundOn;

/** Another open tab follows from its next load. Without `localStorage` it holds for this one. */
export function setSoundOn(on: boolean): void {
  _soundOn.value = on;
  store.set(STORAGE_KEYS.SOUND, on ? 'on' : 'off');
}
