# V1-P0 · Foundation

> **Version:** V1 · **Phase:** P0 · **Wave:** W0 · **Lane:** Lead (an optional helper may take CI)
> **Status:** 🟦 In progress · [current implementation evidence](../../implementation/W0-continuation.md)
> Back to [00-DRIVER.md](../00-DRIVER.md) · Contract: [03-data-model.md](../03-data-model.md) · Stack: [02-architecture.md](../02-architecture.md) · Money: [04](../04-securepay-payments.md) · KYC: [05](../05-identity-verification.md) · Copy: [07](../07-copy-deck.md)

---

## 1. Goal

Set up the repository, tooling, environments and **domain contracts** so that the W1 lanes can work in parallel without stepping on each other. P0 ends at the **Contracts Freeze**: the schema, RLS, shared types, state machines, money helpers and server skeleton are merged, tested and tagged `shared@1.0`.

**Feature IDs in scope.** These are enablers. No user-facing feature is finished in P0.
- PLT-01: PWA shell, manifest, mobile-first layout.
- PLT-02: image pipeline helpers and the data-saver hook.
- PLT-03: message catalogue.
- TAX-01: the DPC-ready logging and PII redaction groundwork.

**Out of scope:** any screen design. The Design Gate is not open yet, so the UI uses unstyled primitives only. No domain service logic either: lanes write that in W1.

## 2. Dependencies, gates, ownership

| Item | Value |
|---|---|
| Depends on | Inputs from the user listed in [00 §10](../00-DRIVER.md#10-inputs-the-lead-needs-from-the-user-ask-once-early): GitHub, Vercel and Supabase accounts |
| Opens gate | **Contracts Freeze**, which unblocks W1 |
| Owner | The Lead owns the whole repository in W0 |
| Hands over | After the freeze, `packages/shared`, `packages/db` and existing migrations stay Lead-owned. Lanes add new migration files only. |

## 3. Tasks

### 3.1 Group A: repo and tooling (sequential, do first)

- [x] **V1-P0-T01 · Monorepo scaffold** · lane: Lead · features: n/a
  - **Do:**
    - Create a `pnpm` workspace with Turborepo containing `apps/web`, `packages/{shared,db,server}`, `supabase/`, `e2e/`, `scripts/` and `.github/workflows/`, following [02 §4](../02-architecture.md#4-repository-layout).
    - Add `.nvmrc` (Node 24), root `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`), ESLint flat config (typescript-eslint, `no-floating-promises`, an `import/no-restricted-paths` rule so client code cannot import `packages/server`), Prettier, and the commit hooks lefthook or husky.
  - **Accept:**
    - `pnpm i && pnpm verify` passes on an empty project.
    - Importing `@gigwura/server` from a client component fails lint.
  - **Test:** `pnpm verify` in CI.
  - **Refs:** 02 §2, 02 §4.

- [~] **V1-P0-T02 · Next.js app scaffold** · lane: Lead · features: PLT-01
  - **Do:**
    - Create a Next.js 16.4.x App Router app with the route groups `(public)`, `(auth)`, `(app)` and `(admin)/admin`, plus an `api/` folder.
    - Add `server-only` guards and a strict CSP via `next.config` headers (allow-list in [02 §6.3](../02-architecture.md#63-other-controls)).
    - Add a PWA `manifest.webmanifest`, icons placeholder and an offline fallback page.
    - Add a `useSaveData()` hook that reads `navigator.connection.saveData` and the `Save-Data` header.
  - **Accept:**
    - `next build` passes.
    - The `/` placeholder renders at 360 px with no horizontal scroll.
    - CSP headers are present.
    - Lighthouse PWA installability passes.
  - **Test:** `e2e/smoke.spec.ts` loads `/` and checks the CSP header.
  - **Refs:** 01 §7.

- [x] **V1-P0-T03 · i18n and message catalogue** · lane: Lead · features: PLT-03
  - **Do:**
    - Install `next-intl` with the single locale `en-GH`.
    - Create `apps/web/messages/en-GH.json`, generated from [07-copy-deck.md](../07-copy-deck.md) by `scripts/copy-sync.ts`, which parses the copy deck tables (`key | text`) into the JSON.
    - Key convention: `area.screen.element`, e.g. `auth.signIn.title`.
    - Add the helpers `t()` (server) and `useT()` (client).
    - Add a lint script `pnpm copy:check`. It fails when code uses a key missing from the JSON, and reports any `TODO_COPY.` keys.
    - Add formatters in `apps/web/src/lib/format.ts`: `formatGHS(pesewas)` gives `GH₵ 1,250.00`, and `formatDate` uses the `Africa/Accra` timezone.
  - **Accept:**
    - The copy sync is idempotent.
    - A missing key fails `pnpm verify`.
    - `formatGHS(125000)` returns `GH₵ 1,250.00`.
  - **Test:** `apps/web/src/lib/format.test.ts`, `scripts/copy-sync.test.ts`.
  - **Refs:** 00 §1 rule 5, 07.

- [~] **V1-P0-T04 · Component kit and tokens from 06** · lane: Lead · features: PLT-01, PLT-04
  - **Do:**
    - Set up Tailwind CSS 4 with the `@theme` tokens from [06 §11](../06-design-system.md#11-implementation-snippet-tailwind-4-theme) in `apps/web/src/ui/tokens.css`, plus `packages/shared/src/categories.ts` holding the category colour map (06 §3.1).
    - Load Figtree with `next/font`. **Check that it has the ₵ glyph (U+20B5)**; if not, configure the fallback described in 06 §3.2. Add `@phosphor-icons/react`.
    - Install the BoardUI **Starter (free)** components listed in 06 §5 with `npx boardui add …`, and restyle them with our tokens. Record which needed components are free and which were built directly on React Aria. Also build MoneyInput (GHS in, pesewas out) and Field (label, hint, error).
    - Every primitive takes a `className` and exposes `data-*` state attributes so the design system can restyle it without API changes.
  - **Accept:**
    - All primitives pass axe in the Playwright a11y smoke.
    - Tap targets are 44 px or larger.
    - `MoneyInput` emits integer pesewas.
  - **Test:** `apps/web/src/ui/MoneyInput.test.tsx`, `e2e/a11y-primitives.spec.ts` (a `/dev/ui` route, only in non-production builds).
  - **Refs:** 00 §1 rule 6 (Design Gate).

### 3.2 Group B: contracts (parallel inside the Lead's work; all merge before the freeze)

- [x] **V1-P0-T05 · `packages/shared`: money, fees, enums** · lane: Lead · features: n/a
  - **Do:**
    - `money.ts`: branded `Pesewas`, `toPesewas(string|number)` (rejects more than 2 decimals and negatives), `fromPesewas`, `sumPesewas`.
    - `fees.ts`: `bpsOf`, `fundingBreakdown` and `releaseBreakdown`, exactly as in [04 §3](../04-securepay-payments.md#3-fee-maths).
    - `enums.ts`: every enum in [03 §6](../03-data-model.md#6-enumerations-postgres-enums-mirrored-in-packagessharedsrcenumsts) as `as const` arrays plus types.
    - `regions.ts` with display keys, and `languages.ts`.
  - **Accept:**
    - 100% branch coverage on money and fees.
    - The enum arrays match the Postgres enums, checked by `packages/db/enum-parity.test.ts`.
  - **Test:** `packages/shared/src/money.test.ts`, `fees.test.ts` (including a fast-check property that `toFreelancer + platformFee === gross`), `packages/db/enum-parity.test.ts`.
  - **Refs:** 04 §3, 03 §6.

- [x] **V1-P0-T06 · `packages/shared`: state machines** · lane: Lead · features: n/a
  - **Do:**
    - In `state/`, add one module per machine in [03 §3](../03-data-model.md#3-state-machines): application, service, job, proposal, offer, contract, milestone, payment, payout, request, dispute, review and kyc.
    - Each module exports `transitions: Record<From, To[]>`, `canTransition` and `assertTransition`. `assertTransition` throws `DomainError('ILLEGAL_TRANSITION', {machine, from, to})`.
    - Guards stay out of this package. They live in the services, because they need data.
  - **Accept:**
    - Every transition listed in 03 §3 is allowed.
    - A generated test of every other pair confirms each is rejected.
  - **Test:** `packages/shared/src/state/*.test.ts`, generated exhaustively.
  - **Refs:** 03 §3.

- [~] **V1-P0-T07 · `packages/shared`: Zod schemas and DomainError map** · lane: Lead · features: n/a
  - **Do:**
    - Write Zod schemas for every client input:
      - profile drafts, service drafts (tiers 1..3, requirements ≤ 10) and job drafts
      - proposal input, offer terms (`ContractTerms`) and delivery input
      - review input, report input, concierge request and payout method input
    - Add `DomainError` (code plus params) and `errorCopyKey(code)`, which maps to `errors.*` keys in the catalogue. Seed the codes listed in 03, 04 and 05: `FORBIDDEN`, `ILLEGAL_TRANSITION`, `RATE_LIMITED`, `SUSPENDED`, `PROPOSAL_ALLOWANCE_EXCEEDED`, `JOB_PROPOSAL_CAP_REACHED`, `MILESTONE_NOT_FUNDABLE`, `AMOUNT_OUT_OF_RANGE`, `KYC_ATTEMPTS_EXCEEDED`, `HANDLE_TAKEN` and the rest.
  - **Accept:**
    - Each schema has valid and invalid fixtures.
    - Every `DomainError` code has a copy key in `en-GH.json`, checked by `pnpm copy:check`.
  - **Test:** `packages/shared/src/schemas/*.test.ts`, `packages/shared/src/errors.test.ts`.
  - **Refs:** 03 §2, 07 §errors.

- [~] **V1-P0-T08 · `packages/db`: Drizzle schema and migrations for every table** · lane: Lead · features: n/a
  - **Do:**
    - Write the Drizzle schema for **every table in [03 §2](../03-data-model.md#2-tables)**, with Postgres enums, checks, unique constraints, foreign keys, generated `search` tsvector columns and the indexes from 03 §5.
    - `drizzle-kit generate` writes SQL into `supabase/migrations/`.
    - Add `packages/db/src/client.ts`: postgres.js through the transaction pooler (`prepare: false`), plus a `withTx(fn)` helper.
    - Generate Supabase types with `supabase gen types typescript --local > packages/db/src/supabase.types.ts` for supabase-js use.
  - **Accept:**
    - `supabase db reset` applies cleanly on an empty local stack.
    - `drizzle-kit check` is clean.
    - The types compile.
  - **Test:** `packages/db/schema.test.ts` (introspects `information_schema` and asserts that every table, column and index in 03 exists).
  - **Refs:** see the excerpt in §4.1.

- [~] **V1-P0-T09 · Triggers and DB functions** · lane: Lead · features: n/a
  - **Do:** in hand-written SQL migrations, create:
    1. `set_updated_at()` on every mutable table.
    2. `on_auth_user_created`, which inserts `public.users` from `auth.users` (display name from the metadata, or the phone or email prefix).
    3. Ledger triggers:
       - `ledger_postings` updates `ledger_accounts.balance_pesewas`.
       - A **deferred constraint trigger** asserts that debits equal credits per `transaction_id`.
       - A check rejects negative balances on `hold:%`, `wallet:%`, `refunds:payable` and `suspense:%`.
    4. A portfolio cap trigger (maximum 12 items).
    5. A handle immutability trigger, which blocks changes once `application_status` is not `draft` or `changes_requested`.
    6. A `platform_config` version bump plus history insert.
    7. `is_admin()`, `has_admin_scope(text)` and `is_suspended(uuid)` (all SQL `stable`, `security definer`, with `search_path` set).
    8. A `consume_rate_limit(key, capacity, refill_per_sec)` token bucket.
    9. The `wallets` view (`security_invoker`).
  - **Accept:**
    - An unbalanced ledger transaction fails at commit.
    - Driving a wallet balance negative fails.
    - The 13th portfolio item fails.
  - **Test:** `supabase/tests/db/ledger-triggers.test.ts`, `portfolio-cap.test.ts`, `handle-lock.test.ts`, `rate-limit.test.ts`.
  - **Refs:** 03 §2.6, 04 §4, §4.3 below.

- [~] **V1-P0-T10 · RLS policies, grants and storage buckets** · lane: Lead · features: n/a
  - **Do:**
    - Enable RLS on every table.
    - Write the policies **exactly per the [03 §4](../03-data-model.md#4-rls-and-grants-matrix) matrix**.
    - `REVOKE ALL` on tables from `anon` and `authenticated`, then grant back the minimum: `GRANT SELECT` where reads are allowed, and `GRANT INSERT`/`UPDATE (cols)` only for the client-writable columns.
    - Create the public views `public_freelancer_profiles` and `public_client_cards`.
    - Create the storage buckets `avatars`, `portfolio`, `service-media`, `contract-files`, `job-attachments`, `credentials` and `dispute-evidence`, with size and MIME limits and policies per 03 §4.
    - Enable Realtime publication on `messages`, `notifications` and `milestones` only.
  - **Accept:**
    - The RLS harness (T11) proves each matrix row, both allowed and denied.
    - No table is readable by `anon` unless the matrix says so.
  - **Test:** `supabase/tests/rls/*.test.ts`, one file per table group.
  - **Refs:** §4.2 below.

- [~] **V1-P0-T11 · RLS test harness** · lane: Lead · features: n/a
  - **Do:**
    - Write `supabase/tests/rls/harness.ts`. It creates users through the admin API (anon, owner, other, admin with the `app_metadata.role='admin'` claim), returns supabase-js clients signed in as each, and runs a fixture factory with the service role.
    - Use Vitest workspace project `rls`, run with `pnpm test:rls` against local Supabase.
  - **Accept:**
    - `pnpm test:rls` runs in CI after `supabase start`.
    - Each test is isolated by unique ids.
  - **Test:** self.
  - **Refs:** 03 §4 (last paragraph).

- [~] **V1-P0-T12 · Seed data** · lane: Lead · features: n/a
  - **Do:** in `supabase/seed.sql`:
    - Insert the 3 categories and their subcategories from [research §7](../../GigWura-Feature-Research.md#7-category-taxonomy-for-the-three-verticals), with stable slugs. `statutory-audit` gets `restricted_to = 'icag_practising'`.
    - Insert job and service **templates** (at least 2 per subcategory, `title_key` pointing into 07).
    - Insert `platform_config` row 1 with the defaults from 03 §2.3.
    - Create the system ledger accounts (`cash:paystack`, `refunds:payable`, `revenue:*`, `expense:*`, `suspense:unmatched`).
    - Write `scripts/seed-demo.ts`, which seeds the persona accounts from 01 §3 (Adjoa, Kojo, Efua, Yaw, Akosua and an ops admin) with profiles and sample services, using the service role.
  - **Accept:**
    - `supabase db reset && pnpm seed:demo` produces a browsable dataset.
    - Re-running the script is idempotent (upsert on stable ids).
  - **Test:** `scripts/seed-demo.test.ts` (row counts), `supabase/tests/db/seed.test.ts`.
  - **Refs:** 01 §3, 03 §2.3.

### 3.3 Group C: server skeleton (parallel with Group B after T08)

- [~] **V1-P0-T13 · Server action wrapper and supabase clients** · lane: Lead · features: n/a
  - **Do:**
    - Write `apps/web/src/lib/supabase/{browser,server,admin}.ts` using `@supabase/ssr` with cookie sessions. `admin.ts` has `import 'server-only'` and uses the service role.
    - Write `packages/server/src/action.ts`. The `action(schema, handler, opts)` wrapper does the following in order:
      1. Parses the input with Zod.
      2. Loads the session user.
      3. Rejects suspended users (`SUSPENDED`).
      4. Applies the optional rate limit (`opts.rateLimit`).
      5. Runs the handler inside `withTx`.
      6. Maps a `DomainError` to `{ ok: false, errorKey }`, and an unknown error to `errors.generic` (logged to Sentry).
  - **Accept:**
    - A suspended user gets `errors.account.suspended`.
    - Invalid input returns field errors keyed for forms.
  - **Test:** `packages/server/src/action.test.ts`.
  - **Refs:** 02 §7, §4.3 below.

- [x] **V1-P0-T14 · Scheduler and task queue** · lane: Lead · features: n/a
  - **Do:**
    - Write `packages/server/src/scheduler/`:
      - `enqueueTask(tx, type, refTable, refId, runAt, seq=0)`, idempotent on `dedupe_key`.
      - `cancelTasks(tx, type, refId)`.
      - `runDueTasks({ limit: 50, budgetMs: 9000 })`, which claims due tasks with `FOR UPDATE SKIP LOCKED`, marks them `running`, dispatches to a registry of handlers (`registerTask(type, handler)`), and marks each `done`, or `failed` with backoff (1 min, 5 min, 30 min, 2 h; `failed` after 5 attempts).
    - Add route handlers `apps/web/src/app/api/cron/sweeper/route.ts` and `reconcile/route.ts`, which check `Authorization: Bearer ${CRON_SECRET}` and call `runDueTasks`. Reconcile is a stub until P3.
    - **L-PAY takes over `scheduler/**` after the freeze** (00 §3.2). P0 ships only the queue mechanics and a `noop` task.
  - **Accept:**
    - Two concurrent sweeper calls never process the same task.
    - A failing handler retries with backoff.
    - A missing bearer returns 401.
  - **Test:** `packages/server/src/scheduler/queue.test.ts` (concurrency test with 2 parallel runners), `e2e/api-cron-auth.spec.ts`.
  - **Refs:** 02 §3 principle 4, §4.4 below.

- [x] **V1-P0-T15 · Notify outbox skeleton and adapters** · lane: Lead · features: n/a
  - **Do:**
    - Write `packages/server/src/notify/`:
      - `notify(tx, userId, type, params, { email?, sms? })` inserts an in-app `notifications` row and, per the user's prefs, `notification_outbox` rows.
      - `drainOutbox()` is registered as the `drain_outbox` task.
      - Email adapter interface with `resend` and `console` drivers. SMS adapter interface with `arkesel`, `hubtel` and `console` drivers.
      - The SMS daily cap is enforced through `sms_log`.
    - **L-MSG takes over `notify/**` after the freeze** and builds the templates. P0 ships the interfaces, the console drivers and one `test` template.
  - **Accept:**
    - `notify()` inside a rolled-back transaction leaves no rows.
    - The console driver logs the rendered message with the phone number redacted.
  - **Test:** `packages/server/src/notify/outbox.test.ts`.
  - **Refs:** 02 §7 (Outbox).

- [~] **V1-P0-T16 · Logger, PII redaction and Sentry** · lane: Lead · features: TAX-01
  - **Do:**
    - Write `packages/server/src/log.ts`, a structured JSON logger with a request id.
    - Add a redaction filter that drops keys matching `/id_number|photo|selfie|image|document|account_number|otp|password|token|secret/i`, masks `+233\d{9}` to `+233*****1234`, and masks `GHA-\d{9}-\d`.
    - Set up Sentry (`@sentry/nextjs`) with `beforeSend` using the same filter, and turn off `sendDefaultPii`.
  - **Accept:** fixture logs containing a Ghana Card number, a phone number and a Smile ID `photo_url` come out redacted.
  - **Test:** `packages/server/src/log.test.ts`.
  - **Refs:** 05 §2 rule 5.

### 3.4 Group D: environments, CI and cost guardrails

- [~] **V1-P0-T17 · Local Supabase config** · lane: Lead · features: n/a
  - **Do:** in `supabase/config.toml`:
    - Turn on the email, phone and Google auth providers.
    - `[auth.hook.send_sms]` pointing to `http://host.docker.internal:3000/api/hooks/send-sms` locally, with a secret.
    - CAPTCHA (Turnstile) disabled locally and enabled in staging.
    - Storage bucket definitions.
    - Inbucket for auth emails.
    - Add the root scripts `pnpm db:start`, `db:reset`, `db:types` and `dev` (runs Next alongside the local stack).
  - **Accept:** a fresh clone gets to a running app with seeded data in 5 commands or fewer, documented in `README.md`.
  - **Test:** a CI job runs those commands.
  - **Refs:** 02 §5.

- [~] **V1-P0-T18 · Staging Supabase and Vercel projects** · lane: Lead · features: n/a
  - **Do:**
    1. Create the Supabase project `gigwura-staging` (Free).
    2. **Run a latency test from Accra.** Use a user-run script, or measure TTFB from a Ghana-hosted VPS or a Ghanaian tester's phone, for eu-west-2 and eu-west-1 (and af-south-1 if offered). Record the result as **D-016** in [01 §2](../01-product-requirements.md#2-decisions-log).
    3. Create the Vercel project `gigwura` (Hobby). Set `vercel.json` regions to match the DB region (e.g. `lhr1`). Set all env vars from [02 §5.1](../02-architecture.md#51-environment-variables-and-secrets) per environment. Previews point at staging.
    4. Link GitHub so every PR gets a preview deploy.
  - **Accept:**
    - A preview URL serves `/`.
    - `/api/health` returns the DB round-trip time.
    - The secrets are not present in the client bundle (grep the build output in CI).
  - **Test:** `e2e/smoke.spec.ts` against the preview; `scripts/check-bundle-secrets.ts`.
  - **Refs:** 02 §1.2, 02 §9.

- [ ] **V1-P0-T19 · Cron schedules and keepalive** · lane: Lead · features: n/a
  - **Do:**
    - In a migration (staging only, guarded by a setting), enable `pg_cron` and `pg_net`. Schedule `sweeper` every 5 minutes and `reconcile` daily at 02:00 UTC, each calling `net.http_post` to the Vercel `/api/cron/*` route with the `CRON_SECRET` bearer stored in Supabase Vault.
    - **Verify that pg_cron runs on the Free plan.** If it doesn't, enable `.github/workflows/cron-fallback.yml` (every 10 minutes, curl with the secret) and record that in the progress log.
    - Add `.github/workflows/keepalive.yml`, which makes a daily REST read against staging to prevent the 7-day pause.
  - **Accept:**
    - `cron.job_run_details` shows successful runs over 24 hours, or the GitHub fallback is green.
    - The `noop` task is processed.
  - **Test:** manual check, logged in [00 §8](../00-DRIVER.md#8-progress-log-append-only).
  - **Refs:** 02 §1.2 caveats 2 and 3, §4.5 below.

- [~] **V1-P0-T20 · CI pipelines** · lane: Lead (helper allowed) · features: n/a
  - **Do:**
    - `.github/workflows/verify.yml`: pnpm cache, `supabase start`, `pnpm verify`. `verify` runs `turbo run typecheck lint test test:rls build copy:check`.
    - `e2e.yml`: start Supabase, `next build && next start` with `PAYSTACK_BASE_URL` pointing at the mock and `KYC_PROVIDER=mock`, then run Playwright with the projects `mobile-chrome` (Pixel 7, Fast 3G throttle on selected specs) and `desktop-chrome`.
    - Upload traces on failure.
  - **Accept:**
    - A PR shows both checks.
    - An E2E failure uploads the trace.
    - The pipeline runs in under 15 minutes.
  - **Test:** self.
  - **Refs:** 08 (testing).

- [x] **V1-P0-T21 · Test tooling and mocks scaffold** · lane: Lead · features: n/a
  - **Do:**
    - Vitest workspace with the projects `unit`, `rls` and `integration`.
    - Playwright config and fixtures in `e2e/fixtures/`: `asUser(persona)`, which signs in through admin-created sessions; and `db`, which runs service-role queries for assertions.
    - Empty HTTP mock servers `e2e/mocks/paystack.ts` and `e2e/mocks/smileid.ts`. L-PAY and L-KYC fill them in.
    - `scripts/webhook-simulator.ts` stub, which signs a Paystack payload with the test secret and POSTs it.
    - `scripts/create-admin.ts`, which sets `app_metadata.role='admin'` and `admin_scopes` through the admin API.
  - **Accept:**
    - `pnpm e2e` runs `smoke.spec.ts` green.
    - `pnpm create-admin --email x --scopes super` works locally.
  - **Test:** `e2e/smoke.spec.ts`.
  - **Refs:** 04 §10, 05 §4.2.

- [x] **V1-P0-T22 · Cost guardrails and dashboards** · lane: Lead · features: n/a
  - **Do:**
    - Add an `/api/health` route (DB ping, cron last-run age).
    - Add a `prune` task, registered daily, that deletes `webhook_events` and `rate_limits` older than 30 days and `sms_log` older than 90 days.
    - Write `docs/ops/cost-checklist.md`, the weekly checklist from 02 §8: DB size, storage, egress, MAU, Vercel usage.
  - **Accept:**
    - `prune` deletes only rows past their age.
    - The checklist file exists and is linked from 00 §8.
  - **Test:** `packages/server/src/scheduler/prune.test.ts`.
  - **Refs:** 02 §8.

- [~] **V1-P0-T24 · Signature components and /dev/ui (opens the Design Gate)** · lane: Lead (a UI helper lane is allowed) · features: PLT-01, PLT-04
  - **Do:**
    - Build `Stamp`, `CategoryBand`, `MilestoneBar`, `MoneyCard` and the chat set (Bubble, SystemLine, MaskNotice, QuickChips, Composer, ActionBar, DeliveryCard, OfferCard) in `apps/web/src/ui/signature/`, following [06 §4](../06-design-system.md#4-signature-components).
    - Build the app shell (top bar, mode-aware bottom navigation, desktop left rail) from 06 §6.
    - Add a `/dev/ui` route (non-production builds only) showing every variant and state.
    - Rebuild the five E mockups ([`docs/design/mockups/E-*.dc.html`](../../design/mockups/)) as static `/dev/ui/screens/*` pages using real copy keys.
  - **Accept:**
    - Every item in 06 §12 is ticked.
    - The five screens match the canvas at 360 px.
    - axe is clean.
    - Stamps carry `aria-label`s.
    - Category colour comes only from `categories.ts`.
  - **Test:** `apps/web/src/ui/signature/*.test.tsx`, `e2e/a11y-primitives.spec.ts`, `e2e/dev-ui-visual.spec.ts` (Playwright screenshots at 360 and 1280 px).
  - **Refs:** 06, 00 §4 (Design Gate). This task can run in parallel with W1 backend lanes. When it is merged and the user signs off, the Design Gate opens.

- [~] **V1-P0-T23 · Contracts Freeze** · lane: Lead · features: n/a
  - **Do:**
    - Review T05 to T16 against 03, 04 and 05 line by line.
    - Tag `shared@1.0`.
    - Tick the Contracts Freeze gate in [00 §4](../00-DRIVER.md#4-gates) and update the status board.
    - Write the W1 lane briefs from [09-agent-playbook.md](../09-agent-playbook.md).
  - **Accept:**
    - All P0 tasks are ticked.
    - `pnpm verify` and E2E smoke are green on `main`.
    - The tag exists.
  - **Test:** full CI.
  - **Refs:** 00 §3, §4.

## 4. Reference snippets

### 4.1 Drizzle excerpt (milestones)
```ts
// packages/db/src/schema/contracts.ts
import { pgTable, uuid, integer, bigint, text, timestamp, date, jsonb, pgEnum, unique, index, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
export const milestoneState = pgEnum('milestone_state', ['scheduled','awaiting_funding','funding_pending','funded','submitted','revision_requested','approved','released','in_dispute','refunded','partially_refunded','cancelled']);
export const milestoneKind = pgEnum('milestone_kind', ['milestone','cycle']);

export const milestones = pgTable('milestones', {
  id: uuid('id').primaryKey().defaultRandom(),
  contractId: uuid('contract_id').notNull().references(() => contracts.id, { onDelete: 'restrict' }),
  seq: integer('seq').notNull(),
  kind: milestoneKind('kind').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  amountPesewas: bigint('amount_pesewas', { mode: 'number' }).notNull(),
  state: milestoneState('state').notNull().default('scheduled'),
  cycleStart: date('cycle_start'), cycleEnd: date('cycle_end'), dueDate: date('due_date'),
  paymentId: uuid('payment_id'),
  fundedAt: timestamp('funded_at', { withTimezone: true }),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  autoApproveAt: timestamp('auto_approve_at', { withTimezone: true }),
  revisionsUsed: integer('revisions_used').notNull().default(0),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedBy: text('approved_by'),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  releasedToFreelancerPesewas: bigint('released_to_freelancer_pesewas', { mode: 'number' }),
  platformFeePesewas: bigint('platform_fee_pesewas', { mode: 'number' }),
  refundedPesewas: bigint('refunded_pesewas', { mode: 'number' }).notNull().default(0),
  checklist: jsonb('checklist'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('milestones_contract_seq').on(t.contractId, t.seq),
  index('milestones_state_idx').on(t.state),
  check('milestones_amount_pos', sql`${t.amountPesewas} > 0`),
  check('milestones_refund_le_amount', sql`${t.refundedPesewas} <= ${t.amountPesewas}`),
]);
```
Use `bigint(..., { mode: 'number' })`. Amounts stay below 2^53, which `toPesewas` guards.

### 4.2 RLS pattern (participant read, server-only write)
```sql
alter table public.contracts enable row level security;
revoke all on public.contracts from anon, authenticated;
grant select on public.contracts to authenticated;

create policy contracts_participant_read on public.contracts
  for select to authenticated
  using (auth.uid() in (client_id, freelancer_id) or public.is_admin());

-- child tables join through the parent
alter table public.milestones enable row level security;
revoke all on public.milestones from anon, authenticated;
grant select on public.milestones to authenticated;
create policy milestones_participant_read on public.milestones
  for select to authenticated
  using (exists (select 1 from public.contracts c
                 where c.id = milestones.contract_id and auth.uid() in (c.client_id, c.freelancer_id)));

-- owner-editable draft with column grants
grant select, insert on public.services to authenticated;
grant update (title, category_id, subcategory_id, description, gallery, tags, billing, tiers, requirements) on public.services to authenticated;
create policy services_owner_insert on public.services for insert to authenticated
  with check (freelancer_id = auth.uid() and status = 'draft' and not public.is_suspended(auth.uid()));
create policy services_owner_update on public.services for update to authenticated
  using (freelancer_id = auth.uid() and status in ('draft','changes_requested'))
  with check (freelancer_id = auth.uid() and status in ('draft','changes_requested'));
create policy services_public_read on public.services for select to anon, authenticated
  using (status = 'published' or freelancer_id = auth.uid());
```

### 4.3 Ledger balance triggers
```sql
create or replace function public.apply_posting() returns trigger language plpgsql as $$
begin
  update public.ledger_accounts a
     set balance_pesewas = a.balance_pesewas +
         case when a.kind in ('asset','expense') then new.debit_pesewas - new.credit_pesewas
              else new.credit_pesewas - new.debit_pesewas end,
         updated_at = now()
   where a.id = new.account_id;
  if not found then raise exception 'ledger account % missing', new.account_id; end if;
  return new;
end $$;
create trigger ledger_postings_apply after insert on public.ledger_postings for each row execute function public.apply_posting();

create or replace function public.assert_balanced() returns trigger language plpgsql as $$
declare d bigint; c bigint;
begin
  select coalesce(sum(debit_pesewas),0), coalesce(sum(credit_pesewas),0) into d, c
    from public.ledger_postings where transaction_id = new.transaction_id;
  if d <> c then raise exception 'unbalanced ledger tx % (debit %, credit %)', new.transaction_id, d, c; end if;
  return null;
end $$;
create constraint trigger ledger_postings_balanced after insert on public.ledger_postings
  deferrable initially deferred for each row execute function public.assert_balanced();

alter table public.ledger_accounts add constraint ledger_liability_nonneg
  check (not (id like 'hold:%' or id like 'wallet:%' or id = 'refunds:payable' or id like 'suspense:%') or balance_pesewas >= 0);
```
`packages/server/src/ledger` creates `hold:{id}` and `wallet:{uid}:*` accounts lazily with `insert … on conflict do nothing` before posting.

### 4.4 Sweeper claim query
```sql
with due as (
  select id from public.scheduled_tasks
   where status = 'pending' and run_at <= now()
   order by run_at
   limit 50
   for update skip locked
)
update public.scheduled_tasks t
   set status = 'running', locked_at = now(), attempts = t.attempts + 1
  from due where t.id = due.id
returning t.*;
```

### 4.5 pg_cron and pg_net schedule
```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- secret stored with: select vault.create_secret('<CRON_SECRET>', 'cron_secret');
select cron.schedule('gw-sweeper', '*/5 * * * *', $$
  select net.http_post(
    url := current_setting('app.base_url') || '/api/cron/sweeper',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    timeout_milliseconds := 10000);
$$);
select cron.schedule('gw-reconcile', '0 2 * * *', $$
  select net.http_post(url := current_setting('app.base_url') || '/api/cron/reconcile',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')));
$$);
```
Set `app.base_url` per project with `alter database postgres set app.base_url = 'https://…';`. Do not schedule these jobs on the local stack; run the sweeper by hand there (`pnpm sweep`).

### 4.6 Search column example
```sql
alter table public.services add column search tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
  setweight(to_tsvector('simple', array_to_string(tags, ' ')), 'B') ||
  setweight(to_tsvector('simple', coalesce(description,'')), 'C')
) stored;
create index services_search_gin on public.services using gin (search);
create extension if not exists pg_trgm;
create index services_title_trgm on public.services using gin (title gin_trgm_ops);
```
Use the `simple` config. English stemming mangles local names and Twi words.

## 5. Exit criteria
- [ ] Every V1-P0 task is ticked under the DoD in 00 §6.
- [ ] `supabase db reset && pnpm seed:demo && pnpm dev` works on a fresh clone.
- [ ] `pnpm verify` (with `test:rls`) and E2E smoke are green in CI.
- [ ] Staging is live on Vercel and Supabase. The cron sweeper processes `noop` every 5 minutes, or the GitHub fallback is active.
- [ ] D-016 (region) is recorded.
- [ ] `shared@1.0` is tagged, and the Contracts Freeze is ticked in 00 §4.
- [ ] The W1 lane briefs are written and the lanes are launched.
