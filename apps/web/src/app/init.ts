import { effect } from '@preact/signals';
import {
  LocalStorageStore,
  STORAGE_KEYS,
  databaseMode,
  getDatabase,
  removeLegacyKeys,
} from '@/shared/lib';
import { onLearnReset, readSoundWith } from '@/entities/learn';
import { initLocale, locale, t } from '@/shared/i18n';
import { currentPath } from '@/shared/lib';
import { initSettings, soundOn } from '@/entities/settings';
import { startSyncBootstrap } from './sync-bootstrap';

// The tab title follows the screen; `t()` reads the language, so it follows that too.
function routeTitle(path: string): string {
  switch (path) {
    case '/progress':
      return `${t('page.progress')} — ${t('app.title')}`;
    case '/profile':
      return `${t('page.profile')} — ${t('app.title')}`;
    case '/about':
      return `${t('page.about')} — ${t('app.title')}`;
    default:
      return t('app.title');
  }
}

/** Resolves when the interface language is ready: render only then, so no string flashes in English. */
export function initApp(): Promise<void> {
  const store = new LocalStorageStore();
  const localeReady = initLocale(store);
  // The sentences read go with the log (P15).
  onLearnReset(() => {
    store.remove(STORAGE_KEYS.READ_SENTENCES);
  });
  readSoundWith(() => soundOn.peek());

  // Opens the database (and resets it if the schema changed), then loads the settings. The shell
  // does not wait for it: a screen that needs the settings shows the loading line until they are in.
  const database = getDatabase();
  void initSettings(database);
  startSyncBootstrap(database);
  void database.then(
    () => {
      if (databaseMode.value === 'indexeddb') {
        removeLegacyKeys(store);
      }
    },
    // Neither IndexedDB nor the memory store's chunk: the stores report their own read errors.
    () => {},
  );

  // Sync documentElement.lang with active locale signal
  if (typeof document !== 'undefined') {
    effect(() => {
      document.documentElement.lang = locale.value;
    });

    effect(() => {
      document.title = routeTitle(currentPath.value);
    });
  }

  return localeReady;
}
