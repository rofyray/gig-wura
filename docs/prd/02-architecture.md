# 02 · Architecture: GigWura V1

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).

---

## 1. Hosting and database decision (D-005)

### 1.1 Options assessed (pricing checked on 2026-11-01)

| Option | Free? | Can it run GigWura V1? | Notes |
|---|---|---|---|
| Firebase Spark | Yes | **No.** Spark has no Functions, no App Hosting, no Storage (removed on 3 Feb 2026) and no phone SMS. | Static demo only |
| Firebase Blaze within free quotas | About $0–2 a month, but needs a billing card | Yes | Phone auth costs $0.20 per SMS to Ghana, and only App Hosting and Functions can be spend-capped |
| **Vercel + Supabase** | **Yes on the free tiers** (see the caveats below) | **Yes** | **Chosen by the user on 2026-11-01** |
| Cloudflare / Netlify free | Yes | Weak fit | Workers caps CPU at 10 ms. Netlify pauses at 300 credits. |

### 1.2 Decision: **Vercel (Next.js hosting) + Supabase (Postgres, Auth, Storage, Realtime, Cron)**

**Free tier limits that matter:**
- **Supabase Free:**
  - 500 MB database on shared CPU, 50k monthly active users (MAU), 1 GB storage with a 50 MB per-file limit, and 5 GB egress (plus 5 GB cached).
  - Realtime: 200 concurrent connections and 2M messages a month. Edge Functions: 500k invocations.
  - 2 projects.
  - **Projects pause after 7 days of inactivity.**
- **Vercel Hobby:**
  - 1M function invocations, 4 h of Active CPU, 100 GB data transfer and 5k image optimisations a month.
  - Cron jobs can run **at most once a day**.

**Caveats, recorded and accepted:**
1. **Vercel Hobby is for "non-commercial personal use only", and "processing payment" counts as commercial.** GigWura V1 is a prototype running in Paystack **test mode**, so it can stay on Hobby while it is a private or pilot prototype. **Move to Vercel Pro ($20 per seat per month) before turning on live Paystack keys or marketing publicly.** This is launch checklist item L-03.
2. **Hobby cron is daily only.** All frequent jobs run through **Supabase Cron (`pg_cron` + `pg_net`)**, which calls a protected Vercel route every 5 minutes. P0 confirms that `pg_cron` works on the Free plan. If it doesn't, a **GitHub Actions scheduled workflow** (every 10 minutes) calls the same route.
3. **Supabase Free pauses after 7 days without activity.** Two things keep it awake: the 5-minute cron traffic, and a daily GitHub Actions "keepalive" request that queries the database through the REST API. The P0 checklist confirms this works.
4. **Storage has a 50 MB per-file limit, and image transformations are Pro-only.** We compress images on the client before upload, and keep deliverables at 10 MB or less in V1.

### 1.3 Phone OTP decision

Supabase Auth's phone sign-in uses the **Send SMS Auth Hook** (available on Free) to send codes through a **Ghanaian SMS gateway**. Arkesel is the default and Hubtel the alternative, at about GHS 0.02–0.03 per SMS. That is roughly 50–100 times cheaper than Twilio or Firebase.

How it works:
1. Supabase generates the code and handles verification.
2. Supabase POSTs to our hook endpoint, `/api/hooks/send-sms` on Vercel. The request is signed in the Standard Webhooks format.
3. The endpoint sends the code through Arkesel.

In local development and CI, the hook's `console` driver logs the code instead, or you use Supabase's local test OTP config.

Email/password and Google OAuth are native to Supabase Auth and free.

---

## 2. Stack

Versions were checked on 2026-11-01. Pin exact versions in P0.

| Layer | Choice | Notes |
|---|---|---|
| Runtime | **Node.js 24 LTS** | Set in Vercel project settings and `.nvmrc` |
| Web framework | **Next.js 16.4.x (App Router), TypeScript strict** | Vercel supports it natively |
| UI | React 19.x, **Tailwind CSS 4.x**, **BoardUI Starter (free) components on React Aria**, **Phosphor** icons, **Figtree** font | Specified in [06-design-system.md](06-design-system.md) (D-022) |
| Forms / validation | React Hook Form + **Zod**, with shared schemas from `packages/shared` | Same schemas on client and server |
| i18n | `next-intl`, locale `en-GH` | All copy lives in `messages/en-GH.json` (see 07) |
| Database | **Supabase Postgres (v15 or later)** | Row Level Security (RLS) on every table |
| DB access (server) | **Drizzle ORM** + `postgres` (postgres.js) connecting through the Supabase **transaction pooler** (port 6543, `prepare: false`) | Gives real transactions and `SELECT … FOR UPDATE` for money |
| DB access (client) | `@supabase/supabase-js` v2 + `@supabase/ssr` (cookie sessions) | Reads under RLS, Realtime subscriptions, Storage uploads |
| Migrations | Drizzle schema in `packages/db` as the single source of truth; `drizzle-kit generate` writes SQL to `supabase/migrations/`; RLS policies, functions, triggers and cron jobs are hand-written in SQL migrations | Applied with `supabase db push` (staging) or `supabase migration up` (local) |
| Auth | **Supabase Auth**: email/password, Google OAuth, phone OTP via the Send SMS Hook | The admin role lives in `app_metadata.role = 'admin'` plus `admin_scopes` (set only with the service role) |
| Files | **Supabase Storage**, private buckets with RLS policies and signed URLs, plus public buckets for published portfolio images | Client-side compression before upload |
| Realtime | **Supabase Realtime**, `postgres_changes` on `messages` and `notifications` (RLS-enforced) | Chat and the notification bell |
| Scheduled work | **Supabase Cron** (`pg_cron` + `pg_net`) runs `POST /api/cron/sweeper` every 5 min and `POST /api/cron/reconcile` daily, authenticated with `CRON_SECRET` | Fallback: GitHub Actions schedule |
| Search | **Postgres full-text search** (`tsvector` + GIN) plus `pg_trgm` for fuzzy matches and typeahead | No external search service in V1 |
| Payments | **Paystack (Ghana)** through a typed `fetch` wrapper; `@paystack/inline-js` 2.28.x on the client | See 04 |
| Identity verification | **Smile ID** Biometric KYC (`GHANA_CARD`) through an adapter; `mock` driver for dev and CI | See 05 |
| Email | **Resend** (free: 3,000 a month, 100 a day) behind an adapter | `console` driver in dev |
| SMS | **Arkesel** (default) or Hubtel behind an adapter | Registered sender ID "GigWura" |
| Error tracking | **Sentry** free tier | PII scrubbing on |
| Testing | **Vitest** (unit), **local Supabase** via `supabase start` (Docker) for integration and RLS tests, **Playwright** (E2E, Android Chrome emulation plus a real-device run) | See 08 |
| Monorepo | **pnpm** workspaces + **Turborepo** | `pnpm verify` is the single CI gate |
| CI/CD | **GitHub Actions** (verify, plus E2E on a PR against local Supabase) + **Vercel Git integration** (preview deploys per PR, production on `main`) | Preview deploys point at the staging Supabase project |

---

## 3. System overview

```mermaid
flowchart LR
  subgraph Client[Browser / PWA - Android first]
    UI[Next.js app]
    PSInline[Paystack InlineJS]
    SMILE[Smile ID web SDK]
    SBJS[supabase-js: auth, realtime, storage, RLS reads]
  end

  subgraph Vercel[Vercel - Next.js 16]
    RSC[Server Components + Server Actions]
    API[Route Handlers /api/*]
    WH[/api/webhooks/paystack\n/api/webhooks/smileid\n/api/paystack/transfer-approval/]
    HOOK[/api/hooks/send-sms/]
    CRON[/api/cron/sweeper\n/api/cron/reconcile/]
  end

  subgraph Supabase
    PG[(Postgres + RLS)]
    AUTH[Auth]
    ST[(Storage)]
    RT[Realtime]
    PGC[pg_cron + pg_net]
  end

  subgraph External
    PS[Paystack API]
    SID[Smile ID API]
    SMS[Arkesel / Hubtel]
    EMAIL[Resend]
  end

  UI --> RSC
  UI --> API
  SBJS <--> AUTH
  SBJS <--> RT
  SBJS --> ST
  SBJS --> PG
  RSC -- Drizzle --> PG
  API -- Drizzle --> PG
  API --> PS
  API --> SID
  PSInline --> PS
  SMILE --> SID
  PS -- webhooks --> WH
  PS -- transfer approval --> WH
  SID -- webhooks --> WH
  WH --> PG
  AUTH -- Send SMS hook --> HOOK --> SMS
  PGC -- every 5 min --> CRON
  CRON --> PG
  CRON --> PS
  CRON --> EMAIL
  CRON --> SMS
  RT -.changes.-> SBJS
```

**Key principles**

1. **The browser never writes money or status columns.** RLS lets clients insert or update only their own draft rows and specific columns. Column-level permission comes from `GRANT UPDATE (col, …)` plus RLS policies. Every state transition goes through a **Server Action or Route Handler**. These validate with Zod, check authorisation, run a Drizzle transaction with row locks, write an activity row, and enqueue notifications in the same transaction (outbox pattern).
2. **There is one domain layer.** `packages/server` holds the services: `ledger`, `securepay`, `payouts`, `contracts`, `kyc`, `notify`, `search`, `safety`, `scheduler`. Next.js server code imports it. No business logic lives in route files.
3. **Webhooks are the source of truth for money.** The Paystack client callback only shows a "confirming payment" state. Funding is applied when a verified `charge.success` webhook arrives, or when the sweeper's verify call confirms the payment. Both paths call the same idempotent `applyChargeSuccess(reference)`.
4. **There is one sweeper.** `/api/cron/sweeper` processes due rows from `scheduled_tasks`, using `FOR UPDATE SKIP LOCKED` in batches of 50, each finishing in under 10 seconds. Its jobs:
   - auto-approve, release, clearance and payouts
   - retainer renewals and reminders
   - publishing reviews when their window closes
   - escalating requests nobody answered
   - proposal allowance resets and stale-job nudges
   - draining the notification outbox

   A separate `/api/cron/reconcile` runs daily.

---

## 4. Repository layout

```text
gig-wura/
├── apps/
│   └── web/                         # Next.js on Vercel
│       ├── messages/en-GH.json      # ALL copy (from 07-copy-deck.md)
│       ├── public/                  # icons, manifest, offline page
│       ├── vercel.json              # regions, headers
│       └── src/
│           ├── app/
│           │   ├── (public)/        # landing, browse, search, service /s/[slug], profile /f/[handle], jobs /j/[id], how-ranking-works, legal
│           │   ├── (auth)/          # sign-in, sign-up, otp, reset, auth callback
│           │   ├── (app)/           # signed-in: dashboard, onboarding, profile, services, jobs, proposals, workroom/[contractId], messages, wallet, settings, notifications
│           │   ├── (admin)/admin/   # ops console (admin role guarded)
│           │   └── api/             # webhooks, hooks/send-sms, cron/*, uploads/sign
│           ├── server/              # server actions per domain (thin) -> packages/server
│           ├── ui/                  # design system (tokens, components) - filled at Design Gate
│           ├── components/          # feature components composed from ui/
│           ├── hooks/               # client hooks (realtime, queries)
│           └── lib/                 # supabase clients (browser/server/admin), formatters, analytics
├── packages/
│   ├── shared/                      # ISOMORPHIC: types, zod schemas, enums, state machines, money, fees, constants
│   ├── db/                          # Drizzle schema (source of truth), typed query helpers, generated Supabase types
│   └── server/                      # SERVER-ONLY: ledger, securepay, paystack client, kyc adapter, notify, contracts, safety, search, scheduler
├── supabase/
│   ├── config.toml                  # local stack config (auth hooks, storage buckets)
│   ├── migrations/                  # generated + hand-written SQL (RLS, functions, triggers, cron)
│   ├── seed.sql                     # taxonomy, config, templates
│   └── tests/                       # RLS tests (pgTAP or SQL)
├── e2e/                             # Playwright specs, fixtures, mocks (paystack, smileid)
├── scripts/                         # seed-demo.ts, webhook-simulator.ts, reconcile-dry-run.ts, create-admin.ts
├── .github/workflows/               # verify.yml, e2e.yml, keepalive.yml, cron-fallback.yml
├── docs/                            # research + PRD (this folder)
└── turbo.json, pnpm-workspace.yaml, package.json
```

---

## 5. Environments

| Env | What runs | Paystack | KYC | SMS / Email | Data |
|---|---|---|---|---|---|
| **local** | `supabase start` (Docker: Postgres, Auth, Storage, Realtime, Studio, Inbucket mail) + `next dev` | Test keys. Webhooks come from `scripts/webhook-simulator.ts`, signed with the test secret, or through a `cloudflared` tunnel. | `mock` or Smile ID sandbox | `console` drivers; Inbucket catches auth emails | `supabase db reset` (migrations + seed) + `pnpm seed:demo` |
| **ci** | GitHub Actions: `supabase start`, `next build && next start`, Playwright | `mock` Paystack server (`e2e/mocks/paystack.ts`) + signed simulated webhooks | `mock` | `console` | Seeded per run |
| **preview** | Vercel preview deploy per PR → staging Supabase | Test keys | Sandbox | console / test | Staging data |
| **staging (the V1 prototype)** | Vercel project `gigwura` (Hobby) + Supabase project `gigwura-staging` (Free) | **Test** keys. Webhook URL registered in the Paystack test dashboard. | Smile ID **sandbox** | Arkesel (low volume), Resend | Pilot seed |
| **production (later)** | Vercel **Pro** + Supabase Pro (when needed) | Live keys, once the business is registered, Paystack approves the marketplace model and Manual Payouts is enabled | Smile ID live | Live | Real |

### 5.1 Environment variables and secrets (set in Vercel project env + `.env.local`)

| Name | Secret? | Used by |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | client and server |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | server only (admin client) |
| `DATABASE_URL` (pooler, port 6543) | **Yes** | Drizzle |
| `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | No | InlineJS |
| `PAYSTACK_SECRET_KEY` | **Yes** | server (API calls + webhook HMAC) |
| `KYC_PROVIDER` (`smileid` or `mock`), `SMILEID_PARTNER_ID`, `SMILEID_API_KEY`, `SMILEID_ENV` (`sandbox` or `production`) | key **Yes** | server |
| `SMS_DRIVER` (`arkesel`, `hubtel` or `console`), `SMS_API_KEY`, `SMS_SENDER_ID` | key **Yes** | send-sms hook, notify |
| `SEND_SMS_HOOK_SECRET` (Standard Webhooks `v1,whsec_…`) | **Yes** | `/api/hooks/send-sms` |
| `EMAIL_DRIVER` (`resend` or `console`), `RESEND_API_KEY`, `EMAIL_FROM` | key **Yes** | notify |
| `CRON_SECRET` | **Yes** | `/api/cron/*` bearer check (pg_cron + GitHub Actions) |
| `HASH_PEPPER` | **Yes** | HMAC for ID numbers and payout account numbers |
| `SENTRY_DSN`, `APP_BASE_URL`, `SUPPORT_WHATSAPP_NUMBER` | No | both |

---

## 6. Security model

### 6.1 Authentication and roles
- **Identity:** Supabase `auth.users`. The profile lives in `public.users` (1:1, created by a trigger on `auth.users` insert).
- **Modes:** `users.modes` (client, freelancer) and `users.active_mode`. These are UX only. Authorisation is always checked against the resource, for example `contracts.client_id = auth.uid()`.
- **Admin:** `auth.users.raw_app_meta_data.role = 'admin'` and `admin_scopes` (`support`, `finance`, `moderation`, `super`), which appear in the JWT. They are set only with the service role, through `scripts/create-admin.ts` or a super-admin action.
  - The helper SQL function `is_admin()` reads `auth.jwt() -> 'app_metadata' ->> 'role'`.
  - Every admin action checks the role server-side and writes to `audit_logs`.
- **Suspension:** `users.status = 'suspended'`. Server actions reject suspended users, and RLS write policies also check `not is_suspended(auth.uid())`.

### 6.2 RLS principles (the full matrix is in [03 §4](03-data-model.md))
- **RLS is enabled on every table.** No table has a policy that allows unrestricted writes.
- **Client-writable rows and columns are limited to:** profile fields, drafts (services and jobs in `draft`), portfolio items, blocks, reports, notification `read_at`, and credential submissions.
- **Columns are restricted with `REVOKE UPDATE` / `GRANT UPDATE (col1, col2)`** to the `authenticated` role.
- **Messages are inserted only through the `send_message` server action** (service role), so masking applies before anyone sees the text.
- **Server-only tables have RLS on with no client policies:** money, ledger, scheduled tasks, webhooks, audit logs and safety events. The service role bypasses RLS.

### 6.3 Other controls
| Control | How |
|---|---|
| Rate limiting | Postgres token bucket (`rate_limits` table + `consume_rate_limit()` function) per user and IP. Covers OTP send (Supabase Auth limits, plus our hook refusing more than 3 per 10 min and 10 per day per number), proposals, messages, uploads and sign-in. |
| Bot protection | Supabase Auth CAPTCHA (hCaptcha or Cloudflare Turnstile, free) on sign-up, sign-in and OTP |
| Webhook security | **Paystack:** HMAC SHA512 of the raw body with the secret key, compared against `x-paystack-signature`, plus an IP allowlist (52.31.139.75, 52.49.173.169, 52.214.14.220). **Smile ID:** `Response-Signature` HMAC check. **Send SMS hook:** Standard Webhooks signature. Every event is deduplicated in `webhook_events`. |
| Transfer approval | The Paystack **transfer approval URL** (`/api/paystack/transfer-approval`) approves a transfer only if a matching `payouts` row exists in `processing` with the same reference and amount. This is defence in depth on top of the server-only transfer calls. |
| File uploads | Server-issued **signed upload URLs** with a fixed path. MIME allowlist (jpeg, png, webp, pdf, docx, xlsx, csv, mp4 ≤ 10 MB). Portfolio images ≤ 2 MB after compression. Private buckets are read through signed URLs. |
| PII | No Ghana Card images are stored and none are fetched. ID numbers are stored masked plus HMAC-hashed. Sentry PII scrubbing is on. Logs redact phone numbers and account numbers. |
| CSP | Strict CSP that allows `js.paystack.co`, `checkout.paystack.com`, `cdn.usesmileid.com` and Smile ID domains, Supabase, and Sentry |
| Secrets | Server-side environment only. `SUPABASE_SERVICE_ROLE_KEY` is imported only from `packages/server` and `apps/web/src/lib/supabase/admin.ts`, which carry `import 'server-only'`. |

---

## 7. Cross-cutting conventions

- **Money:** use `packages/shared/src/money.ts`.
  - The branded type is `Pesewas`. `toPesewas('12.50')` gives `1250`, and `formatGHS(1250)` gives `GH₵ 12.50`.
  - Database columns are `bigint`. Floats are never used.
  - Fee maths uses basis points (see 04 §3).
- **Time:** `timestamptz` everywhere. Display in `Africa/Accra`, which is GMT with no DST. Use `date` columns for calendar dates.
- **IDs:** `uuid` (`gen_random_uuid()`).
  - Paystack transaction references: `gw-ms-{milestoneUuid}-{attempt}`. Allowed characters are hyphens and alphanumerics.
  - Paystack transfer references: `gw-po-{payoutUuid}`. Lowercase, 16–50 characters, and the same reference is reused on retry.
- **Server action shape:** `export const fundMilestone = action(schema, async (input, ctx) => {...})`. The wrapper does the following:
  - validates the input
  - loads the session user and checks for suspension
  - applies the rate limit
  - runs the transaction
  - maps `DomainError` codes to copy keys
- **Errors:** typed domain errors such as `DomainError('MILESTONE_NOT_FUNDABLE')`, mapped to copy keys such as `errors.milestone.notFundable`.
- **Activity log:** every contract mutation inserts into `contract_activity` in the same transaction.
- **Outbox:** notifications are inserted into `notification_outbox` in the same transaction. The sweeper drains the outbox to email and SMS. The in-app row is written immediately.
- **Feature flags:** `platform_config.flags` (jsonb), read on the server.

---

## 8. Cost guardrails (set up in P0, verified in P8)

1. **Stay on the free plans in V1** (Vercel Hobby, Supabase Free). Nothing paid is added without the user's approval (00 §1 rule 8).
2. **Supabase usage:** check the dashboard every week (DB size, egress, storage, MAU). The Lead logs it in the progress log during the pilot.
3. **Database size, staying under 500 MB:**
   - Paginate every list (25 per page).
   - Prune `webhook_events` and `rate_limits` older than 30 days with a cron job.
   - Keep payloads out of the database. Store only hashes and the fields we need.
4. **Egress:**
   - Compress images on the client: WebP, longest side 1600 px, quality 0.8.
   - Serve thumbnails at 400 px, created on the client at upload time, because image transforms are Pro-only.
   - Set `Cache-Control` headers.
5. **Realtime:** subscribe only to the open conversation and to your own notifications. Unsubscribe when the route changes.
6. **Vercel:**
   - Avoid `next/image` optimisation on user uploads (5k transforms a month on Hobby). Use the pre-sized thumbnails with `unoptimized`.
   - Cache public pages with `revalidate` (ISR) where possible.
7. **Cron:** one sweeper every 5 min plus one daily reconcile. Batch size 50. Time-box each run to under 10 seconds.
8. **SMS:** send only OTPs and three money events (payment received, payout sent, dispute decided). Enforce a daily SMS cap in `platform_config.limits`.
9. **Upgrade triggers** (each needs user approval):
   - Live payments → Vercel Pro.
   - DB over 400 MB, storage over 800 MB, or pausing becoming a problem → Supabase Pro ($25 a month).

---

## 9. Regions

| Resource | Region | Reason |
|---|---|---|
| Supabase project | **eu-west-2 (London)** or eu-west-1 (Ireland). Confirm the lowest-latency option from Accra in P0. Use af-south-1 only if Supabase offers it and it measures faster. | Latency to Ghana |
| Vercel functions | Same region as the database, e.g. `lhr1` (London), set in `vercel.json` `regions` | Keeps the server close to the DB |

Record the final choice as **D-016** in P0.
