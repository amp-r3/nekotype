# Deployment

How Nekotype gets to Cloudflare Pages, and how to set that up. The requirements are in [Backend](../spec/backend.md) and in [Budgets and quality](../spec/quality.md).

The application is a static SPA (`apps/web/dist/`) with an API behind `/api/*`: Pages Functions (`functions/api/[[route]].ts` mounts the Hono app of `apps/api`) and a D1 database. It is served at the domain root, so `VITE_BASE` stays at its default `/`.

`wrangler.toml` in the repository root is the source of truth for the project's bindings, variables and databases (production, preview and local): change them there, not in the dashboard. Secrets are the exception ([below](#secrets)).

**Production:** <https://nekotype.pages.dev>. **Previews:** one URL per pull request.

## The pipeline

`.github/workflows/deploy.yml` runs on every pull request and on every push to `main`, except a push of Markdown files only. Which checks run for a change, and in which jobs, is in [What CI runs](../architecture/quality-gates.md#what-ci-runs). The `deploy` job waits for them: a failure blocks it, a job skipped for the scope of the change does not.

1. **Migrations of the preview database.** `wrangler d1 migrations apply DB --env preview --remote`. All previews share this database.
2. **Preview.** `wrangler pages deploy apps/web/dist`: a pull request gets its own preview, a push to `main` goes to the preview branch `release-candidate` first. A pull request from a fork is checked but never deployed, since it cannot read secrets.
3. **Smoke test.** `apps/web/scripts/smoke-deploy.mjs` requests the deployment that was just made. It shows what the dev server and the unit tests cannot: how Cloudflare Pages answers routes, missing assets and unknown paths ([ADR 039](../adr/039-redirects-rewrite-to-root.md)).
4. **Production,** on `main` only: the migrations of the production database, the same build, the smoke test again. A failed candidate stops the workflow before this step ([ADR 045](../adr/045-e2e-on-production-bundle-and-gated-deploy.md)).

The smoke test runs by hand against any address:

```bash
pnpm --filter @nekotype/web exec tsx scripts/smoke-deploy.mjs https://nekotype.pages.dev
```

## One-time setup

1. Create the Pages project (the workflow also does this on its first run), and check that it got exactly `nekotype.pages.dev`, without a random suffix:
   ```bash
   pnpm exec wrangler pages project create nekotype --production-branch=main
   pnpm exec wrangler pages project list
   ```
2. Create the two databases and put their `database_id` values into `wrangler.toml` (they are not secrets):
   ```bash
   pnpm exec wrangler d1 create nekotype
   pnpm exec wrangler d1 create nekotype-preview
   ```
3. Copy **Account ID** from the Cloudflare dashboard → _Workers & Pages_ → _Overview_.
4. Create an API token with the **Cloudflare Pages — Edit** and **D1 — Edit** permissions (_My Profile_ → _API Tokens_).
5. Add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` under _Settings_ → _Secrets and variables_ → _Actions_.
6. Set the [secrets](#secrets) of the application.
7. Push to `main`, or run the _Deploy_ workflow by hand (`workflow_dispatch`).

A custom domain needs no rebuild or code change (_Workers & Pages_ → _nekotype_ → _Custom domains_), but the production origin must stay: the users' local data is bound to it ([ADR 025](../adr/025-rename-to-nekotype-and-new-pages-origin.md)).

## Secrets

Secrets of the application are set with wrangler, never in `wrangler.toml`:

```bash
pnpm exec wrangler pages secret put <NAME> --project-name nekotype                 # production
pnpm exec wrangler pages secret put <NAME> --project-name nekotype --env preview   # previews
```

- **Sign-in,** production only: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Previews have no sign-in: Google accepts no wildcard redirect URI.
- **Reports,** both environments: `TURNSTILE_SECRET_KEY`, the secret of the production widget and of the preview widget ([ADR 092](../adr/092-report-dialog-turnstile-keys-by-host-and-fail-closed-secret.md)).

### Local secrets

Only signing in and sending reports need them; the tests do not. Copy `.dev.vars.example` to `.dev.vars` in the repository root (git ignores it) and fill it in.

- **Sign-in** needs the OAuth clients of [ADR 084](../adr/084-oauth-seam-state-cookie-verified-addresses.md). The Google client lists `http://localhost:5173/api/auth/google/callback` as a redirect URI. GitHub allows one callback URL per app, so `http://localhost:5173` has an OAuth App of its own.
- **Reports** take Cloudflare's test secret, which is in the example file.

With `pnpm run dev` and `pnpm run dev:api` running, open `http://localhost:5173/api/auth/github` (or `/google`).

## Manual deploy

```bash
pnpm run verify   # a passing build within the budgets
pnpm exec wrangler d1 migrations apply DB --env production --remote
pnpm exec wrangler pages deploy apps/web/dist --project-name nekotype --branch=main
```

## Headers, redirects and the 404 page

Vite copies these files of `apps/web/public/` into `apps/web/dist/` verbatim:

- **`_headers`:** hashed files under `/assets/*` are cached for a year, `/index.html` is always revalidated so that a new deploy is picked up, and every answer carries the hardening headers.
- **`_redirects`:** rewrites each route of the application to `/` and redirects the old addresses; it has no catch-all on purpose ([Architecture](../spec/architecture.md), "Routing of requests").
- **`404.html`:** without it Pages answers every unknown path, a missing `/assets/*` file included, with `index.html` and a `200`, which is then cached as `immutable` ([ADR 077](../adr/077-static-404-page.md)). `vite dev` and `vite preview` do not serve it for unknown paths: open `/404.html`, or run `pnpm exec wrangler pages dev apps/web/dist`.
