---
name: verify
description: Runs Nekotype (Vite, the local API with D1, headless Chromium) and checks a change in the running app, with one negative case and evidence. Use before opening a PR that changes app code, or when asked to verify, run or screenshot the app. Not for intermediate commits, docs or tests only.
---

# Verify a change in the running app

Unit tests, types and lint do not count here: the hooks and CI run them. Drive the changed behaviour in the real app and show what happened.

Run every command from the repository root. The servers keep running between calls; shell variables do not.

## 1. Choose what to drive

Read the diff (`git diff origin/main...HEAD`, `git diff HEAD` and the untracked files in `git status`), then write down before starting anything:

- the user scenario that reaches the changed code, and what must be seen if it works;
- at least one negative case: input that must be rejected or must answer with an error.

| Change                                                 | Drive                                                                                                                              |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`, `packages/engine`, `packages/model`        | The screen in Chromium (step 4). Focus, keys, IME or layout touched: assert that too, not only the text                            |
| `apps/api`, `functions`, migrations                    | `curl` to the local `/api` (step 3)                                                                                                |
| `packages/shared`, sync                                | Both                                                                                                                               |
| OAuth sign-in, `/api/reports`, two devices             | The sync server with fake providers (step 5)                                                                                       |
| Chunks, `_redirects`, `404.html`, the production build | `pnpm run build` before step 2, then open port 8788 instead of 5173; `POST` and `DELETE` answer `403` there (`APP_ORIGIN` is 5173) |
| Scripts, hooks, CI                                     | Run the script itself on a good and on a bad input; no servers needed                                                              |

## 2. Install and start

Needs Node 24+ and pnpm 10+ (`corepack enable`). No secrets are needed: without `.dev.vars` only OAuth sign-in and reports are off. Never read, create or change `.dev.vars`.

```bash
pnpm install --frozen-lockfile
pnpm --filter @nekotype/web exec playwright install chromium   # does nothing when it is there
ss -ltnp | grep -E ':(5173|8788)\b' || echo "ports are free"
```

If a port is taken, the server is not yours: do not stop it, tell the user. The ports are fixed, because `APP_ORIGIN` and the Vite proxy name them.

Create the local database and the test user, then start both servers. `setsid` gives each server a process group of its own, so step 6 can stop all its children. The server writes its own PID, which names the group: `$!` would be wrong where `setsid` forks (a shell with job control).

```bash
export WRANGLER_SEND_METRICS=false
V=apps/web/verify.local && mkdir -p $V   # ignored by git (*.local)
pnpm run db:migrate:local
HASH=$(printf %s verify-token | sha256sum | cut -d' ' -f1)
pnpm exec wrangler d1 execute DB --local --command "
  DELETE FROM users WHERE id = 'verify-user';
  INSERT INTO users (id, email, display_name, created_at) VALUES ('verify-user', 'verify@example.test', 'verify', 0);
  INSERT INTO user_stats (user_id, device_seq, last_sync_at) VALUES ('verify-user', '{}', 0);
  INSERT INTO sessions (id_hash, user_id, expires_at) VALUES ('$HASH', 'verify-user', 4102444800000);"
setsid sh -c 'echo $$ > "$1"; exec pnpm run dev:api' sh $V/api.pid > $V/api.log 2>&1 < /dev/null &
setsid sh -c 'echo $$ > "$1"; exec pnpm run dev --strictPort' sh $V/web.pid > $V/web.log 2>&1 < /dev/null &
for url in http://localhost:8788/api/me http://localhost:5173/api/me; do
  curl -s -o /dev/null -w "$url %{http_code}\n" --retry 60 --retry-delay 1 --retry-all-errors $url
done
```

Both lines must end with `401` (the API answers, and Vite proxies to it). Anything else: read `$V/api.log` and `$V/web.log`. Both servers pick up later edits of the code by themselves; a new migration needs a restart.

## 3. Drive the API

The cookie `nt_session=verify-token` is the signed-in test user. Go through 5173, as the browser does. A request that changes something needs the `Origin` header.

```bash
API=http://localhost:5173/api; AUTH='Cookie: nt_session=verify-token'; ORIGIN='Origin: http://localhost:5173'
BODY='{"v":5,"deviceId":"018f0000-0000-7000-8000-0000000000e2","seq":1,"after":0,"log":null,"settings":null}'
curl -sS -w ' %{http_code}\n' -H "$AUTH" $API/me                                         # 200, the profile
curl -sS -w ' %{http_code}\n' -H "$AUTH" -H "$ORIGIN" -d "$BODY" $API/sync               # 200 {"lastSeq":1,...}
curl -sS -w ' %{http_code}\n' $API/me                                                    # 401 unauthenticated
curl -sS -w ' %{http_code}\n' -H "$AUTH" -d "$BODY" $API/sync                            # 403 bad_origin
curl -sS -w ' %{http_code}\n' -H "$AUTH" -H "$ORIGIN" -d '{"v":4}' $API/sync             # 400 invalid_body
```

These show the setup works; replace them with requests that reach the change. The expected codes are in `docs/spec/backend.md`. One user syncs at most once per 5 s (`429`). To see the stored rows: `pnpm exec wrangler d1 execute DB --local --command "SELECT ..."`.

## 4. Drive the web app

Write a throwaway Playwright test in `apps/web/verify.local/`: there it can use the helpers of `apps/web/e2e/lib/`, which put learning data into IndexedDB (`seedLog`, `learnedLog`, `openRecall`) and answer tasks (`answer`). Start from this and change the scenario:

```bash
V=apps/web/verify.local
cat > $V/playwright.config.ts <<'TS'
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  outputDir: './results',
  reporter: 'list',
  retries: 2, // for ERR_NETWORK_CHANGED only, see below
  use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5173', actionTimeout: 10000 },
});
TS
cat > $V/change.spec.ts <<'TS'
import { test, expect } from '@playwright/test';
import { FIELD, openRecall } from '../e2e/lib/learn';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => console.log('page error:', error.message));
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText;
    if (reason !== 'net::ERR_ABORTED') console.log(reason, request.url());
  });
});

test('a recall task takes the right romaji and keeps the focus', async ({ page }) => {
  await openRecall(page, 'し');
  await page.keyboard.type('shi');
  await expect(page.getByTestId('task-session')).toHaveText('learning · 2 of 30');
  await expect(page.locator(FIELD)).toBeFocused();
  await page.screenshot({ path: 'verify.local/right.png' });
});

test('negative: a wrong key and Cyrillic text are not taken as an answer', async ({ page }) => {
  await openRecall(page, 'し');
  await page.keyboard.press('KeyX');
  await expect(page.locator('[data-task-missed]')).toHaveText('x');
  await page.keyboard.insertText('ы');
  await expect(page.getByText('Switch your keyboard layout to English')).toBeVisible();
  await expect(page.getByTestId('task-session')).toHaveText('learning · 1 of 30');
  await page.screenshot({ path: 'verify.local/wrong.png' });
});

test('the signed-in test user', async ({ page, context }) => {
  await context.addCookies([
    { name: 'nt_session', value: 'verify-token', url: 'http://localhost:5173' },
  ]);
  // The real button, with the trip to Google cut out: the session is already in the cookie.
  await page.route('**/api/auth/google', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<script>location.replace("/")</script>' }),
  );
  await page.goto('/profile');
  await page.getByRole('button', { name: 'sign in with Google' }).click();
  await page.waitForURL('/');
  await page.goto('/profile');
  await expect(page.getByTestId('account-name')).toHaveText('verify');
  await page.screenshot({ path: 'verify.local/signed-in.png' });
});
TS
pnpm --filter @nekotype/web exec playwright test -c verify.local
```

The app asks the server who is signed in only after a sign-in, so the cookie alone leaves it a guest. Delete the tests the change does not need.

Open each screenshot with the Read tool: a passing assertion does not show a broken layout. For more examples see `apps/web/e2e/`: keys, layouts and IME in `input.spec.ts`. For a phone layout use `devices['Pixel 7']`; the WebKit engine only runs in `pnpm run e2e`.

**A test that fails and then passes (`flaky`):** Chromium drops its requests with `net::ERR_NETWORK_CHANGED` when a network interface of the machine appears or goes away, for example while a Docker container of another project restarts in a loop (`docker ps` shows `Restarting`). The development server sends hundreds of small requests, so it is hit the most. Accept a `flaky` test only when its failed attempt printed that error, and say so in the report; any other flaky test is a finding. Do not stop containers you did not start.

If Chromium does not start because a system library is missing (a fresh cloud machine), run `pnpm --filter @nekotype/web exec playwright install --with-deps chromium`; it needs root.

## 5. Sign-in, reports, two devices

These need fake providers, which only the sync server has. It builds the app, uses a database of its own, starts on port 5274 and stops by itself. Run the nearest file of `apps/web/e2e/sync/`:

```bash
pnpm --filter @nekotype/web exec playwright test -c playwright.sync.config.ts report
```

## 6. Stop and clean up

Always, also after a failure. Read the screenshots and logs first: this deletes them.

```bash
V=apps/web/verify.local
for name in web api; do [ -f $V/$name.pid ] && kill -TERM -- -"$(cat $V/$name.pid)"; done
sleep 3
ss -ltnp | grep -E ':(5173|8788)\b' || echo "servers stopped"
pnpm exec wrangler d1 execute DB --local --command "DELETE FROM users WHERE id = 'verify-user'"
rm -rf $V
git status --short   # only the change itself
```

## 7. Report

If something failed, fix the cause and drive the scenario again; do not report an earlier run. Then report:

- **Verdict:** works, does not work, or could not be verified (say what blocked it).
- **Scenario:** what was done and the real output of it (status and body, the Playwright lines) or the screenshot.
- **Negative case:** the input and the rejection that was seen.
- **Not checked:** what this run did not cover, and anything slow or unstable.
- **Servers:** stopped, the ports are free.

If a step here was wrong, correct this file in the same change.
