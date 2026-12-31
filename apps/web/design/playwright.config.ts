import { defineConfig } from '@playwright/test';
import { soundOff } from '../e2e/lib/sound';

// The snapshots of the design system (docs/design/workflow.md): run by `pnpm run design:build`.
process.env['TZ'] = 'UTC';

const url = 'http://localhost:4275';

export default defineConfig({
  testDir: '.',
  outputDir: '../dist-design/results',
  snapshotPathTemplate: '../dist-design/shots/{arg}{ext}',
  timeout: 20_000,
  fullyParallel: true,
  workers: 4,
  // The wait for a silent network hung once in six runs, and one failure costs the whole build.
  retries: 1,
  reporter: 'list',
  use: {
    baseURL: url,
    storageState: soundOff(url),
    viewport: { width: 1120, height: 800 },
    timezoneId: 'UTC',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'en', use: { locale: 'en-US' } },
    { name: 'ru', use: { locale: 'ru-RU' } },
  ],
  webServer: {
    command: 'pnpm exec vite preview --port 4275 --strictPort',
    cwd: '..',
    url,
    reuseExistingServer: false,
  },
});
