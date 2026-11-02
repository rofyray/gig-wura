# GigWura

V1 foundation for a Ghana-first freelance marketplace. Next.js 16.4.3, React 19, Node 24, pnpm 10.9.0, Supabase Postgres and Drizzle. Paystack test mode and Smile ID sandbox/mock only.

Start with [the implementation driver](docs/prd/00-DRIVER.md). Current implementation evidence and outstanding work are in [the W0 continuation](docs/implementation/W0-continuation.md); [W1 briefs](docs/implementation/W1-launch.md) are prepared but gated on Contracts Freeze.

## Local development

Install Node 24 (see `.nvmrc`), pnpm 10.9.0, Supabase CLI 2.116.0 and Docker Desktop. Start Docker, then:

```sh
pnpm install --frozen-lockfile
pnpm db:start
pnpm db:reset
pnpm env:local
pnpm seed:demo
pnpm dev
```

The app serves `http://127.0.0.1:3000`. GigWura's local Supabase uses ports 56320–56329, separately from other local projects. `env:local` writes ignored mode-600 root and app `.env.local` files from the local stack; it refuses nonlocal URLs. It generates local-only cron and hash secrets. Do not use it for staging.

## Verification

```sh
pnpm verify       # typecheck, lint, copy, unit, build, RLS, database tests
pnpm test:coverage
pnpm exec playwright install chromium
pnpm e2e          # production build required (included in verify)
pnpm e2e:ui       # starts a development server for the gallery/screens
pnpm db:check
```

Database tests fail if local credentials are missing; they never silently skip. They require localhost URLs and insert only isolated test records. Ledger test entries remain as append-only records until the next local reset. `pnpm db:reset` deletes only this project's local database; do not run remote resets.

`pnpm copy:sync` regenerates `apps/web/messages/en-GH.json` from the copy deck. The checker handles literal keys in ordinary and rich namespaced translations. Dynamic key coverage, complete policy coverage and full domain E2E journeys are still outstanding.

## Current behavior

The root and offline routes remain foundation placeholders. Run `pnpm dev` and open `/dev/ui` for the component gallery, or `/dev/ui/screens/landing`, `/browse`, `/workroom`, `/pay` and `/wallet` under that screen prefix for the five direction-E fixtures. They have local demo interactions and are unavailable in production.

`/api/health` reports DB reachability and cron age. The authenticated sweeper runs the queue, heartbeat, console outbox and pruning tasks. Reconciliation remains a 501 stub for the payments lane.

`pnpm seed:demo` creates six local personas and three sample services; the SQL seed includes 26 subcategories and 104 templates. Demo accounts use `<persona>@gigwura.example.test` (adjoa, kojo, efua, yaw, akosua, ops) and the public local-only password `GigWura-local-demo-2026!`. These fixtures are restricted to the local stack. [Developer tooling](docs/implementation/W0-tooling.md) covers admin access and authenticated browser fixtures.

No application auth flow, provider payment/KYC flow or admin console is complete. A protected [foundation preview](https://gigwura-ftquplfzm-lynxsphynxco.vercel.app) serves the placeholder. It has no staging database yet, so health reports unconfigured. GitHub app access is pending for automatic previews. No live payment key, hosted cron or external notification provider is enabled.

## Schema ownership

The Lead owns `packages/shared`, `packages/db` and existing migrations. The schema and policies are **not frozen**. Use `pnpm db:generate` for Drizzle changes; handwritten migrations use `supabase migration new`. `pnpm db:types` regenerates the committed local Supabase types. Read PRD03 before changing any contract.

The public profile views deliberately expose a narrow column projection as owner-executed security-barrier views while base profile tables deny public access. Private KYC/application/contact columns are excluded and covered by access tests. Wallet access is server-only because the underlying ledger denies client access.
