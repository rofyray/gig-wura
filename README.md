# GigWura

V1 foundation for a Ghana-first freelance marketplace. Next.js 16.4.3, React 19, Node 24, pnpm 10.9.0, Supabase Postgres and Drizzle. Paystack test mode and Smile ID sandbox/mock only.

Start with [the implementation driver](docs/prd/00-DRIVER.md). Current implementation evidence and outstanding work are in [the W0 checkpoint](docs/implementation/W0-checkpoint.md); [W1 briefs](docs/implementation/W1-launch.md) are prepared but gated on Contracts Freeze.

## Local development

Install Node 24 (see `.nvmrc`), pnpm 10.9.0, Supabase CLI 2.116.0 and Docker Desktop. Start Docker, then:

```sh
pnpm install --frozen-lockfile
pnpm db:start
pnpm db:reset
pnpm env:local
pnpm dev
```

The app serves `http://127.0.0.1:3000`. GigWura's local Supabase uses ports 56320–56329, separately from other local projects. `env:local` writes ignored mode-600 root and app `.env.local` files from the local stack; it refuses nonlocal URLs. It generates local-only cron and hash secrets. Do not use it for staging.

## Verification

```sh
pnpm verify       # typecheck, lint, copy, unit, build, RLS, database tests
pnpm test:coverage
pnpm exec playwright install chromium
pnpm e2e          # production build required (included in verify)
pnpm db:check
```

Database tests fail if local credentials are missing; they never silently skip. They require localhost URLs and insert only isolated test records. Ledger test entries remain as append-only records until the next local reset. `pnpm db:reset` deletes only this project's local database; do not run remote resets.

`pnpm copy:sync` regenerates `apps/web/messages/en-GH.json` from the copy deck. The checker handles literal keys in ordinary and rich namespaced translations. Dynamic key coverage, complete policy coverage and full domain E2E journeys are still outstanding.

## Current behavior

The root and offline routes are unstyled foundation placeholders using approved copy. They are not the finished direction-E screens. `/api/health` checks DB reachability. Cron routes reject absent/invalid bearers and return 501 for authorized requests until the queue and reconciliation implementations land; they never pretend a job ran.

No application auth flow, provider payment/KYC flow or admin console is complete. No staging deployment, live payment key, hosted cron or external notification provider is enabled by this scaffold.

## Schema ownership

The Lead owns `packages/shared`, `packages/db` and existing migrations. The schema and policies are **not frozen**. Use `pnpm db:generate` for Drizzle changes; handwritten migrations use `supabase migration new`. `pnpm db:types` regenerates the committed local Supabase types. Read PRD03 before changing any contract.

The public profile views deliberately expose a narrow column projection as owner-executed security-barrier views while base profile tables deny public access. Private KYC/application/contact columns are excluded and covered by access tests. Wallet access is server-only because the underlying ledger denies client access.
