import { onLearnReset } from '@/entities/learn';
import { LocalStorageStore, STORAGE_KEYS } from '@/shared/lib';

// The numbers of the sentences read (docs/spec/learning-sentences.md, "Storage"): a list of this device.

const store = /* @__PURE__ */ new LocalStorageStore();

/** The list while `localStorage` does not keep it; null where it does. */
let kept: ReadonlySet<number> | null = null;

onLearnReset(() => {
  kept = null;
});

export function readIds(): ReadonlySet<number> {
  if (kept !== null) return kept;
  try {
    const value: unknown = JSON.parse(store.get(STORAGE_KEYS.READ_SENTENCES) ?? '[]');
    if (Array.isArray(value) && value.every((id) => typeof id === 'number')) return new Set(value);
  } catch {
    // An unreadable value is an empty list.
  }
  return new Set();
}

function write(ids: ReadonlySet<number>): void {
  const text = JSON.stringify([...ids]);
  store.set(STORAGE_KEYS.READ_SENTENCES, text);
  kept = store.get(STORAGE_KEYS.READ_SENTENCES) === text ? null : ids;
}

/** Reads the stored list first, so the numbers of another tab stay. */
export function addReadId(id: number): void {
  write(new Set([...readIds(), id]));
}

export function clearReadIds(): void {
  write(new Set());
}
