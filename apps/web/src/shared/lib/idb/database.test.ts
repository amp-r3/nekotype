import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MockInstance } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { createDatabaseProvider, openDatabase } from './database';
import { openRaw, deleteRaw } from './idb';
import { DATABASE_NAME, SCHEMA_VERSION, STORES, STORE_NAMES } from './schema';

/**
 * The schema as last released to `main`. When this fails, raise `SCHEMA_VERSION` and only then copy
 * the new version and stores here. It sees the stores, not the format of their records: a change of
 * that format needs a new version too, and no test notices it.
 */
const SCHEMA_SNAPSHOT = {
  version: 11,
  stores: [
    { name: 'settings' },
    { name: 'log' },
    { name: 'forecasts' },
    { name: 'outbox' },
    { name: 'meta' },
  ],
};

it('changes the stores only together with SCHEMA_VERSION', () => {
  expect(
    { version: SCHEMA_VERSION, stores: STORES },
    'The IndexedDB schema changed: raise SCHEMA_VERSION, then update SCHEMA_SNAPSHOT',
  ).toEqual(SCHEMA_SNAPSHOT);
});

class FailingFactory extends IDBFactory {
  override open(): IDBOpenDBRequest {
    throw new Error('refused');
  }
}

/** A second "tab": a connection that never closes on versionchange, with another schema version. */
function holdStaleConnection(factory: IDBFactory): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DATABASE_NAME);
    req.onupgradeneeded = () => {
      for (const name of STORE_NAMES) req.result.createObjectStore(name);
    };
    req.onerror = () => {
      reject(req.error ?? new Error('open failed'));
    };
    req.onsuccess = () => {
      const tx = req.result.transaction('meta', 'readwrite');
      tx.objectStore('meta').put(SCHEMA_VERSION + 1, 'schemaVersion');
      tx.oncomplete = () => {
        resolve();
      };
    };
  });
}

describe('openDatabase', () => {
  let factory: IDBFactory;
  let info: MockInstance<typeof console.info>;

  beforeEach(() => {
    factory = new IDBFactory();
    info = vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a new database silently and writes the schema version', async () => {
    const db = await openDatabase(factory);
    expect(db.hasStores(STORE_NAMES)).toBe(true);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).not.toHaveBeenCalled();
  });

  it('keeps the data when the schema matches', async () => {
    const first = await openDatabase(factory);
    await first.put('settings', 'current', { a: 1 });
    first.close();
    const second = await openDatabase(factory);
    expect(await second.get('settings', 'current')).toEqual({ a: 1 });
  });

  it('resets a database with another schemaVersion', async () => {
    const first = await openDatabase(factory);
    await first.put('settings', 'current', { a: 1 });
    await first.put('meta', 'schemaVersion', SCHEMA_VERSION + 1);
    first.close();
    const second = await openDatabase(factory);
    expect(await second.get('settings', 'current')).toBeUndefined();
    expect(await second.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database left at schema 2 (no results and records stores)', async () => {
    const old = await openRaw(factory, DATABASE_NAME, ['settings', 'delta', 'meta']);
    await old.db.put('meta', 'schemaVersion', 2);
    await old.db.put('delta', 'current', { learn: 1 });
    old.db.close();
    const db = await openDatabase(factory);
    expect(db.hasStores(STORE_NAMES)).toBe(true);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(db.hasStores(['delta'])).toBe(false);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database left at schema 3 (no snapshot and outbox stores)', async () => {
    const old = await openRaw(factory, DATABASE_NAME, [
      'settings',
      'delta',
      'meta',
      'results',
      'records',
    ]);
    await old.db.put('meta', 'schemaVersion', 3);
    await old.db.put('delta', 'learn', { learn: 1 });
    old.db.close();
    const db = await openDatabase(factory);
    expect(db.hasStores(STORE_NAMES)).toBe(true);
    expect(db.hasStores(['log', 'outbox'])).toBe(true);
    expect(db.hasStores(['delta', 'snapshot'])).toBe(false);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database of schema 6 (P7) and creates the store forecasts (schema 7, P8)', async () => {
    const old = await openRaw(factory, DATABASE_NAME, ['settings', 'log', 'outbox', 'meta']);
    await old.db.put('meta', 'schemaVersion', 6);
    await old.db.put('log', 'own:open', { kept: false });
    old.db.close();

    const db = await openDatabase(factory);

    expect(db.hasStores(['forecasts'])).toBe(true);
    expect(await db.getAll('forecasts')).toEqual([]);
    expect(await db.getAll('log')).toEqual([]);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database of schema 5 (P6) and creates the store log (schema 6, P7)', async () => {
    const old = await openRaw(factory, DATABASE_NAME, [
      'settings',
      'delta',
      'snapshot',
      'outbox',
      'meta',
    ]);
    await old.db.put('meta', 'schemaVersion', 5);
    await old.db.put('delta', 'learn', { learn: 1 });
    old.db.close();

    const db = await openDatabase(factory);

    expect(db.hasStores(['log'])).toBe(true);
    expect(await db.getAll('log')).toEqual([]);
    // `delta` and `snapshot` left with sync format 3 (PR 11).
    expect(db.hasStores(['delta', 'snapshot'])).toBe(false);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database with a missing store', async () => {
    const old = await openRaw(factory, DATABASE_NAME, ['settings', 'meta']);
    await old.db.put('meta', 'schemaVersion', SCHEMA_VERSION);
    old.db.close();
    const db = await openDatabase(factory);
    expect(db.hasStores(STORE_NAMES)).toBe(true);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database whose meta cannot be read', async () => {
    const first = await openDatabase(factory);
    first.close();
    const bad = await openRaw(factory, DATABASE_NAME, STORES);
    await bad.db.delete('meta', 'schemaVersion');
    bad.db.close();
    const db = await openDatabase(factory);
    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database of schema 4 (P5) with its results and records stores', async () => {
    const old = await openRaw(factory, DATABASE_NAME, [
      'settings',
      'delta',
      'snapshot',
      'outbox',
      'meta',
      'results',
      'records',
    ]);
    await old.db.put('meta', 'schemaVersion', 4);
    await old.db.put('meta', 'typingIntervals', [120]);
    await old.db.put('settings', 'current', { typing: { script: 'both' } });
    await old.db.put('results', 'r1', { id: 'r1' });
    await old.db.put('records', 'current', { k: 1 });
    old.db.close();

    const db = await openDatabase(factory);

    expect(await db.get('meta', 'schemaVersion')).toBe(SCHEMA_VERSION);
    expect(await db.get('settings', 'current')).toBeUndefined();
    expect(await db.get('meta', 'typingIntervals')).toBeUndefined();
    expect(db.hasStores(['results'])).toBe(false);
    expect(db.hasStores(['records'])).toBe(false);
    expect(db.hasStores(STORE_NAMES)).toBe(true);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('resets a database of schema 10: its log and outbox are of format 6 (schema 11, P10)', async () => {
    const old = await openRaw(factory, DATABASE_NAME, STORES);
    await old.db.put('meta', 'schemaVersion', 10);
    await old.db.put('log', 'own:open', { kept: false });
    await old.db.put('outbox', 'current', { seq: 1 });
    await old.db.put('forecasts', 'hiragana:k@1', { kept: false });
    old.db.close();

    const db = await openDatabase(factory);

    expect(SCHEMA_VERSION).toBe(11);
    expect(await db.getAll('log')).toEqual([]);
    expect(await db.get('outbox', 'current')).toBeUndefined();
    expect(await db.getAll('forecasts')).toEqual([]);
    expect(await db.get('meta', 'schemaVersion')).toBe(11);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('writes several stores in one transaction', async () => {
    const db = await openDatabase(factory);
    await db.write([
      { op: 'put', store: 'settings', key: 'current', value: 1 },
      { op: 'put', store: 'log', key: 'own:open', value: 2 },
    ]);
    expect(await db.get('settings', 'current')).toBe(1);
    expect(await db.get('log', 'own:open')).toBe(2);
    await db.write([{ op: 'delete', store: 'log', key: 'own:open' }]);
    expect(await db.get('log', 'own:open')).toBeUndefined();
  });

  it('closes its connection on versionchange so another tab can delete the database', async () => {
    const db = await openDatabase(factory);
    await expect(deleteRaw(factory, DATABASE_NAME)).resolves.toBeUndefined();
    await expect(db.get('settings', 'current')).rejects.toBeDefined();
  });

  it('rejects a delete that another tab blocks', async () => {
    await holdStaleConnection(factory);
    await expect(openDatabase(factory)).rejects.toThrow('blocked');
  });
});

describe('createDatabaseProvider', () => {
  it('resolves to IndexedDB and shares one connection', async () => {
    const provider = createDatabaseProvider(new IDBFactory());
    expect(provider.mode.value).toBe('pending');
    const [a, b] = await Promise.all([provider.getDatabase(), provider.getDatabase()]);
    expect(a).toBe(b);
    expect(provider.mode.value).toBe('indexeddb');
  });

  it('falls back to memory when IndexedDB is missing', async () => {
    const provider = createDatabaseProvider(undefined);
    const db = await provider.getDatabase();
    await db.put('settings', 'current', 1);
    expect(await db.get('settings', 'current')).toBe(1);
    expect(provider.mode.value).toBe('memory');
  });

  it('falls back to memory when the open fails', async () => {
    const provider = createDatabaseProvider(new FailingFactory());
    await provider.getDatabase();
    expect(provider.mode.value).toBe('memory');
  });

  it('settles in memory mode when a delete is blocked, instead of waiting', async () => {
    const factory = new IDBFactory();
    await holdStaleConnection(factory);
    const provider = createDatabaseProvider(factory);
    await provider.getDatabase();
    expect(provider.mode.value).toBe('memory');
  });
});

describe('createDatabaseProvider: failed writes', () => {
  it('switches to the memory notice when a write fails after the database opened', async () => {
    const provider = createDatabaseProvider(new IDBFactory());
    await provider.getDatabase();
    expect(provider.mode.value).toBe('indexeddb');
    provider.failWrites();
    expect(provider.mode.value).toBe('memory');
  });
});
