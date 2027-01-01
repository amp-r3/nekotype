import { defineConfig, devices } from '@playwright/test';
import { soundOff } from './e2e/lib/sound';

// The sync tests (ADR 091) run against the production bundle served by `wrangler pages dev`
// together with the real API code, a local D1 and a fake OAuth provider: `e2e/sync-server/` builds
// and starts it. Chromium only; two devices are covered below the browser (ADR 052). A test
// signs in as the user named in the cookie `e2e_user`; every test uses a name of its own, because
// the database lives for the whole run. That makes the tests independent, so two run at once on
// the one server (ADR 098). Their learning sessions jump over the pauses (`e2e/lib/clock.ts`).
const port = Number(process.env['E2E_SYNC_PORT'] ?? 5274);
const baseURL = `http://localhost:${String(port)}`;

export default defineConfig({
  testDir: './e2e/sync',
  // Two devices and a server: more than the 15 s of the other tests, less than a session in real
  // time (ADR 145).
  timeout: 20_000,
  expect: {
    timeout: 8000,
  },
  fullyParallel: false,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    storageState: soundOff(baseURL),
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node e2e/sync-server/start.mjs',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180000,
    env: { E2E_SYNC_PORT: String(port) },
  },
});
