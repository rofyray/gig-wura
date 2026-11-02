# 08 · Testing and QA

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> **Rule:** a task is only ticked when its tests pass end to end ([00 §6](00-DRIVER.md#6-definition-of-done)). This file says which tests exist, how they run and what "pass" means.

---

## 1. Test pyramid and tools

| Layer | Tool | Runs against | Scope | Where |
|---|---|---|---|---|
| **Unit** | Vitest | Pure TypeScript (no I/O) | money and fee helpers, state machines, Zod schemas, masking regexes, name matching, search token building, ranking formula, receipt numbering | `packages/*/src/**/*.test.ts` |
| **Property** | Vitest + `fast-check` | Pure ledger engine, plus local Postgres for the integration variant | ledger invariants over random event sequences (§7) | `packages/server/src/ledger/*.property.test.ts` |
| **RLS** | Vitest + `@supabase/supabase-js` with JWTs signed by the local stack's JWT secret | Local Supabase (`supabase start`) | every table and bucket, with both allow and deny cases (§8) | `supabase/tests/rls/*.test.ts` |
| **Integration** | Vitest | Local Supabase + Paystack mock + KYC mock | server services and actions: funding, release, payouts, refunds, disputes, sweeper tasks, webhooks, send-sms hook | `packages/server/src/**/*.int.test.ts` |
| **E2E** | Playwright | `next build && next start` + local Supabase + mocks | journeys J1–J8 (§5), plus per-task specs | `e2e/*.spec.ts` |
| **Performance** | Lighthouse CI | Production build in CI, plus the staging URL | budgets in §9 | `.lighthouserc.json` |
| **Accessibility** | `@axe-core/playwright` inside the E2E specs, plus a manual keyboard and screen-reader pass in P8 | E2E pages | WCAG 2.2 AA | `e2e/a11y.spec.ts` + inline `checkA11y()` |
| **Real device** | Playwright `connectOverCDP` to Chrome on an Android phone (USB debugging, `adb forward tcp:9222 localabstract:chrome_devtools_remote`), or a manual script | Staging | J1–J8 on a mid-range Android phone (e.g. a Samsung Galaxy A-series or Tecno) | `e2e/device/README.md` |

### 1.1 Playwright projects
```ts
// e2e/playwright.config.ts (excerpt)
projects: [
  { name: 'android-pixel7', use: { ...devices['Pixel 7'] } },
  { name: 'android-small', use: { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
      userAgent: devices['Galaxy S9+'].userAgent } },               // Galaxy A-series class
  { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
],
```
- **Fast 3G throttle:** a fixture that calls CDP `Network.emulateNetworkConditions`:
  - `latency: 562.5` ms
  - `downloadThroughput: 180_000` bytes/s (1.44 Mbps)
  - `uploadThroughput: 84_375` bytes/s (675 kbps)
  - It is applied in `@slow-network` tagged tests and in the J2 performance check.
- **CPU slowdown:** 4x through CDP `Emulation.setCPUThrottlingRate` in the same fixture.
- Every journey runs on `android-small` in CI. `android-pixel7` and `desktop-chrome` run nightly.

---

## 2. Environments for tests

| Need | Local / CI | Staging |
|---|---|---|
| Database, auth, storage, realtime | `supabase start` (Docker), then `supabase db reset` (migrations + `seed.sql`), then `pnpm seed:test` | Staging Supabase project |
| Paystack | `e2e/mocks/paystack.ts`. Set `PAYSTACK_BASE_URL=http://localhost:4010` (§3.1). | Paystack **test mode** |
| Paystack webhooks | Signed by the mock server or by `scripts/webhook-simulator.ts` | Real test-mode webhooks |
| KYC | `KYC_PROVIDER=mock` (05 §4.2) | Smile ID sandbox (05 §4.3) |
| SMS | `SMS_DRIVER=console`, which also writes to `sms_log`, plus a test-only read endpoint (§3.4) | Arkesel (low volume, to team phones only) |
| Email | `EMAIL_DRIVER=console` + Inbucket (`http://localhost:54324`) for Supabase auth emails | Resend test domain |
| Clock | Clock override (§6) | Real time. Timers are shortened through `platform_config` on staging (§6.3). |

---

## 3. Mocks and simulators

### 3.1 Paystack mock server (`e2e/mocks/paystack.ts`)
A small HTTP server (Hono or Node `http`) that implements every endpoint the client in [04 §9](04-securepay-payments.md) calls:
`/transaction/initialize`, `/transaction/verify/:ref`, `/transaction` (list), `/bank`, `/bank/resolve`, `/transferrecipient`, `/balance`, `/transfer`, `/transfer/verify/:ref`, `/transfer` (list) and `/refund`.

- **State:** in memory, per test run.
- **Scenario control:** `POST /__scenario { reference | recipient | default, outcome }`. Outcomes:

| Outcome | Behaviour |
|---|---|
| `success` | Charge or transfer succeeds |
| `failed` | Charge or transfer fails |
| `abandoned` | Customer never completes the charge |
| `amount_mismatch` | Verify returns a different amount |
| `currency_mismatch` | Verify returns a non-GHS currency |
| `transfer_failed` | Transfer fails |
| `transfer_reversed` | Transfer succeeds, then reverses |
| `refund_failed` | Refund fails |
| `refund_needs_attention` | Refund goes to needs-attention |
| `timeout` | Request hangs for 25 s (exercises the inconclusive path) |
| `low_balance` | `/balance` returns less than the payout needs |

- **Webhooks:** after a state change it POSTs the matching webhook (`charge.success`, `transfer.success`/`failed`/`reversed`, `refund.processed`/`failed`) to `APP_BASE_URL/api/webhooks/paystack`. Each is signed with HMAC SHA512 over the raw body using the test secret. A configurable delay (default 300 ms) and a `duplicate: true` flag (sends the webhook twice) are available.
- **Popup stub:** a fake `@paystack/inline-js` (aliased in test builds with `NEXT_PUBLIC_PAYSTACK_MOCK=1`). `resumeTransaction` calls the mock's `/__complete/:accessCode` endpoint, then fires `onSuccess` or `onCancel` according to the scenario.
- **Inspection:** `GET /__log` returns every request so tests can assert on `currency: 'GHS'`, `channels`, the reference format and amounts in pesewas.

### 3.2 Webhook simulator (`scripts/webhook-simulator.ts`)
- **CLI:** `pnpm webhook:sim <event> --ref <reference> [--amount 152925] [--status success] [--dup] [--bad-signature]`.
- It builds a realistic payload, signs it with `PAYSTACK_SECRET_KEY` and posts it to `--url` (default `http://localhost:3000/api/webhooks/paystack`).
- Use it in local development, and for manual tests against staging over a tunnel.

### 3.3 KYC mock driver
- This is the server mock described in [05 §4.2](05-identity-verification.md). The outcome is chosen by the **last digit** of the ID number.
- The client renders a fake capture step with a `data-testid="kyc-mock-capture"` button.
- About 2 seconds after the capture is submitted, the mock posts a correctly signed webhook to `/api/webhooks/smileid`.

### 3.4 SMS, OTP and email in tests
- The `console` drivers print `[sms] to=+233… body=…` and insert into `sms_log` (hashed recipient, template and params). In **test mode only**, the params also include the OTP.
- **Test-only route:** `GET /api/test/last-otp?phone=+233…` returns the latest OTP for that number.
  - It is compiled in only when `ENABLE_TEST_ROUTES=1`.
  - It returns 404 unless `NODE_ENV !== 'production'` **and** `VERCEL_ENV !== 'production'`.
  - It is guarded by `TEST_ROUTES_SECRET`.
  - A build-time check fails the production build if `ENABLE_TEST_ROUTES` is set.
- **Alternative:** use Supabase local `[auth.sms.test_otp]` in `config.toml` to give fixed OTPs to persona numbers (`+233200000001=123456` and so on). This is the preferred approach for persona logins.
- **Email:** Supabase auth emails go to Inbucket, and the Inbucket REST API is read in tests. Notification emails from Resend go through the console driver, and tests assert on the `notification_outbox` rows.

---

## 4. Seeded personas (test accounts)

These are created by `pnpm seed:test` (`scripts/seed-test.ts`) through the Supabase admin API and Drizzle. The personas come from [01 §3](01-product-requirements.md#3-users-and-personas). All of them use test OTPs (§3.4) and the password `Test-Pass-2026!`. The password is for local and staging use only and is stored in `scripts/seed-test.ts` as a fixture.

| Key | Name / handle | Phone | Email | Modes | Fixture state |
|---|---|---|---|---|---|
| `adjoa` | Adjoa Mensah | +233200000001 | adjoa@test.gigwura.app | client | `client_profiles`: entity_type `individual`, region `greater-accra`, city Accra, business_name "Adjoa's Closet", instagram link. Verified phone. No payment yet. |
| `kojo` | Kojo Asante | +233200000002 | kojo@test.gigwura.app | client | entity_type `company`, business_name "Asante Hardware Ltd", region `ashanti`, city Kumasi, team_size `11-50`, industry Retail |
| `efua` | Efua Owusu / `efua-books` | +233200000003 | efua@test.gigwura.app | freelancer | application `approved`, kyc `verified`, badges `verified_id` and `icag_member`, languages en (native) and fat (native), category `accounting-finance`, skills bookkeeping, VAT, QuickBooks, payroll; tools quickbooks, xero, excel. Published services: "Monthly bookkeeping for small shops" (monthly, 3 tiers: 50 000 / 120 000 / 250 000 pesewas) and "VAT and E-VAT setup" (one-off, 1 tier, 80 000). Payout method: MoMo MTN 0551234987 (resolved name "EFUA OWUSU"), default and verified. |
| `yaw` | Yaw Boateng / `yaw-socials` | +233200000004 | yaw@test.gigwura.app | freelancer | application `approved`, kyc `verified`, category `digital-marketing`, a Google Digital Marketing certification (self-declared), languages en and tw. Service "Instagram handling, 12 posts a month" (monthly, 3 tiers). No payout method yet, which tests adding one. |
| `akosua` | Akosua Darko / `akosua-va` | +233200000005 | akosua@test.gigwura.app | freelancer | application `draft` with a complete profile, kyc `none`, category `admin-va`, languages en, tw and gaa. Used by J1. |
| `ama-new` | Ama Nyarko | +233200000006 | ama@test.gigwura.app | (none) | Brand-new account with no profile. Used for sign-up paths. |
| `ops` | Ops Admin | +233200000099 | ops@test.gigwura.app | admin | `app_metadata.role = 'admin'`, `admin_scopes` `support`, `finance`, `moderation` |
| `super` | Super Admin | +233200000098 | super@test.gigwura.app | admin | scopes `super` |

The seed also creates:
- the categories, subcategories, templates and `platform_config` from `supabase/seed.sql`;
- one open job from Kojo: "Set up VAT/E-VAT and train my staff", milestones type, budget range 100 000 to 300 000;
- 12 extra published freelancers across the 3 categories, for search and pagination tests.

Fixtures are exported as typed constants from `e2e/fixtures/personas.ts`. A `loginAs(page, 'adjoa')` helper signs in through OTP, using the fixed test OTP.

### 4.1 Payment and KYC test data

| Purpose | Value | Source |
|---|---|---|
| MoMo test (staging, Paystack test mode) | **055 123 4987**, MTN, no PIN or OTP | [04 §10](04-securepay-payments.md) |
| Card success | 4084 0840 8408 4081, CVV 408, any future expiry | 04 §10 |
| Card with PIN and OTP | 5060 6666 6666 6666 666, CVV 123, PIN 1234, OTP 123456 | 04 §10 |
| Card declined | 4084 0800 0000 5408, CVV 001 | 04 §10 |
| Insufficient funds | 4084 0800 0067 0037, CVV 787 | 04 §10 |
| Refund failed / needs attention | 4084 0800 0067 1803 (CVV 180) / 4084 0800 0067 1902 (CVV 190) | 04 §10 |
| KYC mock, clear | `GHA-123456789-0` | 05 §4.2 |
| KYC mock, face mismatch / spoof / manual review | ID numbers ending in -2 / -3 / -4 | 05 §4.2 |
| Smile ID sandbox, clear | given_names "Amina Fatou", last_name "Clearwater", any valid-format GHA number | [05 §4.3](05-identity-verification.md) |
| Smile ID sandbox, face fail / ID not found / spoof | Twinley / Ghostwell / Masquero | 05 §4.3 |

---

## 5. Journey specs (V1 acceptance)

Every journey has these rules:
- It starts from a fresh `supabase db reset` plus `seed:test`, or from per-test transactional fixtures where that is possible.
- It runs on `android-small` with `checkA11y()` on each main screen.
- It ends with a **ledger assertion helper**, `expectLedgerBalanced()`, which checks every invariant in [04 §4.3](04-securepay-payments.md).

Amounts below use the defaults: 10% platform fee and 1.95% processing fee.

### J1: A freelancer joins and goes live (`e2e/j1-freelancer-onboarding.spec.ts`)
1. **Given** `ama-new` is signed out. **When** they sign up with phone +233200000006 and enter the test OTP, then choose "I want to work". **Then** `users.is_freelancer = true`, the onboarding is `started` and the freelancer onboarding route loads.
2. **When** they complete the profile: photo upload (compressed client-side; assert the stored size is 500 KB or less), headline, bio, region `greater-accra`, languages en and tw, category `admin-va`, at least 3 skills, tools, rates in GH₵ and 1 portfolio item. **Then** the completeness meter shows 100% and the submit button is enabled.
3. **When** they try to put a phone number in the bio. **Then** the server rejects it with the `contact_details_in_profile` validation message.
4. **When** they start verification: consent, then `GHA-123456789-0` with the profile names, then mock capture. **Then** the status shows "We're checking your details". Within 5 s the mock webhook makes `kyc_status = 'verified'`. The `kyc_verifications` row has a `masked_id_number` and an `id_number_hash`, and **no column or log line contains the full ID number** (assert by grepping the server log buffer for the `GHA-\d{9}-\d` pattern).
5. **When** they submit the application. **Then** `application_status = 'submitted'` and the freelancer sees the "Under review" message with the 48 hour target.
6. **When** `ops` signs in and approves the application in the admin console. **Then** `application_status = 'approved'`, `published = true`, the `verified_id` badge is present and an `audit_logs` row exists. The freelancer gets a notification (in-app plus email outbox).
7. **When** the freelancer creates a 3-tier one-off service and submits it, and `ops` approves it. **Then** the service is `published` and visible on `/s/[slug]` while signed out, and it appears in search for one of its tags.
8. **Negative case:** a second account using the same Ghana Card number ends in `manual_review`, and a `duplicate_id` safety event is recorded.

### J2: A client buys a package with SecurePay (`e2e/j2-buy-package.spec.ts`)
1. **Given** `adjoa` is signed in and `efua` has the published service "VAT and E-VAT setup" (80 000 pesewas, with requirements). **When** Adjoa searches "VAT", filters by Verified and ICAG, and opens the service. **Then** the price shows `GH₵ 800.00` and the fee line reads "Payment processing GH₵ 15.60", with a total of `GH₵ 815.60`.
2. **When** she continues to checkout and pays (scenario `success`). **Then** the UI shows "Confirming your payment…" and then "Payment received". In the database:
   - `payments.status = success` with `total_pesewas = 81560`
   - milestone 1 is `funded` and the contract is `awaiting_requirements`
   - the ledger has a `fund` transaction: Dr cash:paystack 81560 minus fees, Cr hold:M 80000, Cr revenue:processing_fee 1560
   - a receipt is issued, numbered `GW-2026-000001`
3. **When** she submits the requirements. **Then** the contract is `active` and Efua is notified.
4. **When** Efua submits a delivery with a 2 MB PDF. **Then** the milestone is `submitted`, `auto_approve_at` is now plus 5 days, and the reminders are scheduled.
5. **When** Adjoa approves. **Then** the milestone is `released`, the `release` ledger entry shows Cr wallet:efua:clearing 72000 and Cr revenue:platform_fee 8000, a `clearing_items` row has `available_at` at now plus 3 days, and Efua's wallet shows clearing `GH₵ 720.00`.
6. **When** the clock advances 3 days and the sweeper runs (§6). **Then** the clearing item is `available`, a payout of 72 000 to MoMo is created and moves through processing to success via the mock webhook, the ledger shows `payout_init` then `payout_success` with `expense:transfer_fees` of 100, the wallet available balance is 0 and the lifetime paid-out total is 72 000. An SMS "payout sent" is logged.
7. **When** both parties submit reviews. **Then** each review is `sealed` until both are in, then `published`, and the service rating shows on the page.
8. **Variants** (each runs as its own test):
   - **Duplicate webhook:** the `fund` entry is applied once.
   - **Abandoned popup:** after the verify task the milestone is back to `awaiting_funding`, and retrying creates attempt 2 with reference `gw-ms-{id}-2`.
   - **Amount mismatch:** the milestone is not funded and an admin alert row exists.
   - **Paid twice:** the second payment is refunded automatically.
   - **Webhook missing:** the `verify_payment` task funds the milestone.
   - **Slow network:** the Fast 3G throttle is on and LCP on `/s/[slug]` is 2.5 s or less (Lighthouse in CI, timing check here).

### J3: A client posts a job and hires (`e2e/j3-job-hire.spec.ts`)
1. **Given** `kojo` is signed in. **When** he posts a milestones job from the "VAT/E-VAT setup" template with a budget of 100 000 to 300 000, public visibility and the Twi language preference. **Then** the job is `pending_review`, `ops` approves it, and it becomes `open` and searchable.
2. **When** `efua` and `yaw` submit proposals. **Then**:
   - Each proposal shows a fee preview ("You'll receive GH₵ X").
   - `proposal_allowances.used` goes up by 1 for each of them.
   - A second proposal from Efua on the same job is rejected (unique per job).
   - With the cap set to 2 in `platform_config` for this test, a third freelancer is blocked with the "job is full" message.
3. **When** Kojo shortlists Efua, messages her, and declines Yaw with the reason "hired_other". **Then** Yaw is notified with the reason.
4. **When** Kojo sends an offer: 2 milestones at 50/50 of 200 000. **Then** Efua accepts, the contract is `active`, milestone 1 is `awaiting_funding`, milestone 2 is `scheduled`, the proposal is `hired` and the other proposals are closed when Kojo marks the job filled.
5. **When** milestone 1 is funded (card success), delivered, sent back for one revision and then approved. **Then** milestone 2 becomes `awaiting_funding`.
6. **When** milestone 2 is funded and Kojo does nothing after delivery. **Then** after advancing 5 days the sweeper auto-approves it (`approved_by = 'auto'`), the reminders on days 3 and 4 were sent, the contract becomes `completed` and the review window opens.
7. **Ledger:** released totals are 2 × 90 000 to clearing and 2 × 10 000 platform fee. The client invoice receipt shows the neutral company withholding tax note, because `client_entity_type = company` (D-003).

### J4: A monthly retainer runs (`e2e/j4-retainer.spec.ts`)
1. **Given** `adjoa`. **When** she buys Efua's "Monthly bookkeeping" Standard tier (120 000 a month). **Then** a monthly contract is created, cycle 1 is funded at checkout, and `monthly.next_cycle_start_date` is cycle 1's start plus 1 month.
2. **When** cycle 1 is delivered and approved. Per-cycle checklists (WRK-03) are V1.5, so V1 doesn't assert on them. **Then** the release and clearing behave as in J2.
3. **When** the clock advances to the next cycle start minus 3 days. **Then** the `open_cycle` task moves cycle 2 to `awaiting_funding` and Adjoa is notified. **When** she doesn't fund it for 2 days. **Then** `remind_funding` fires.
4. **When** she funds cycle 2 and it runs. **Then** `cycle_count = 2`.
5. **When** Adjoa pauses the retainer. **Then** no cycle 3 opens after advancing past the next start date, and the contract state is `paused`. **When** she resumes it. **Then** cycle 3 is scheduled from the resume date.
6. **When** Adjoa cancels with notice. **Then** the contract ends after the current cycle is released, its state becomes `ended`, and no `open_cycle` task remains pending.
7. **Negative case:** if a cycle is unfunded past its start plus 7 days, the contract is paused automatically and both parties are notified.

### J5: A refund and a dispute (`e2e/j5-refund-dispute.spec.ts`)
1. **Given** a contract between `kojo` and `yaw` with milestone 1 (100 000) funded and submitted. **When** Kojo requests a partial refund of 50 000 with the reason "quality". **Then** a `contract_requests` row is `open` and `respond_by` is now plus 3 days.
2. **When** Yaw declines and Kojo escalates. **Then** a dispute is opened and the milestone is `in_dispute`. The auto-approve task is cancelled (assert that it does not fire after advancing 6 days).
3. **When** Yaw submits a response with evidence, `ops` reviews the Workroom evidence and decides on a split of 60 000 to Yaw and 40 000 to Kojo. **Then** in one transaction:
   - a `release` entry on 60 000 (fee 6 000, 54 000 to clearing)
   - a `refund_init` of 40 000 and a `refunds` row
   - the milestone becomes `partially_refunded`
   - the mock processes the refund, giving `refund_processed`
   - both parties receive the written outcome (notification plus SMS for the dispute decision)
   - `expectLedgerBalanced()` passes and `hold:M` is 0
4. **Variant, no response:** if Yaw ignores the refund request, then after 3 days the request is `escalated`. It is **not** accepted automatically.
5. **Variant, refund fails:** with the `refund_failed` scenario, the money is back in `hold:M` and an admin alert exists.
6. **Variant, refund accepted:** when the freelancer accepts the refund, the milestone is `refunded` and the processing fee is not refunded. The copy shown says so.

### J6: Concierge (`e2e/j6-concierge.spec.ts`)
1. **Given** a signed-out visitor. **When** they submit "Tell us what you need" with a name, a WhatsApp number, the text "Need someone to run my Instagram and post daily" and the category digital-marketing. **Then** a `concierge_requests` row is `new` and the confirmation screen shows the WhatsApp support link.
2. **When** `ops` opens the concierge queue, assigns the request to themselves, shortlists `yaw` plus 2 seeded freelancers with notes and clicks "Send". **Then** the status is `sent`. If the requester has or creates an account (sign-up with the same phone links the request), they see a shortlist page and each freelancer receives a `job_invites` row or a private invite.
3. **When** the client opens Yaw's profile from the shortlist and sends a message, then Yaw sends a custom offer and the client accepts. **Then** the contract has `source = 'concierge'` and the request becomes `hired`.

### J7: An off-platform attempt is blocked (`e2e/j7-off-platform.spec.ts`)
1. **Given** `adjoa` and `yaw` have no contract between them. **When** Yaw sends "Call me on 024 123 4567 or WhatsApp wa.me/233241234567, pay to my MoMo". **Then**:
   - The stored and displayed message has the number and link masked (e.g. `[hidden]`) and `masked = true`.
   - Yaw sees the warning about losing SecurePay protection.
   - A `safety_events` row of type `contact_info_masked` exists.
2. **Then:** emails, Instagram handles with "DM me", spaced digits ("0 2 4 1 2 3…") and digits written as words ("zero two four…") are also masked. This is a table-driven test of the masking regexes.
3. **When** a contract exists between them. **Then** a phone number in the contract Workroom chat is **not** masked, because `has_contract = true`.
4. **When** Yaw sends more than 20 messages in a minute. **Then** the rate limit returns a friendly error and a `rate_limited` safety event exists.

### J8: Account suspension (`e2e/j8-suspension.spec.ts`)
1. **Given** `efua` has an available balance of 50 000 and a published service. **When** `ops` suspends Efua with the reason code `policy_off_platform` and a message. **Then**:
   - `users.status = 'suspended'`
   - her profile and services are no longer public (404 on `/f/efua-books` while signed out)
   - an `audit_logs` row exists
2. **When** Efua signs in. **Then** she sees the suspension screen with the reason and the appeal contact. Every server action returns `ACCOUNT_SUSPENDED`. Her pending payout is moved `queued → on_hold`.
3. **When** `ops` releases the payout hold after review. **Then** the payout proceeds to success and the ledger balances.
4. **When** `ops` reinstates the account. **Then** the profile is public again, and the reinstatement is recorded in the audit log.

---

## 6. Time travel for timers

Timers covered: auto-approve, clearance, cycles, review windows, request escalation, offer expiry and requirements deadlines.

### 6.1 Clock abstraction
- All server code reads time from `packages/server/src/clock.ts` (`now()`). Calling `new Date()` directly in domain code is a lint error, enforced with an ESLint `no-restricted-syntax` rule scoped to `packages/server/src/**`.
- In test environments, `now()` returns `realNow + offsetMs`. The offset is read from the `test_clock` row (a single-row table created only by a test migration that loads when `ENABLE_TEST_ROUTES=1`), cached for 1 s.

### 6.2 Test-only routes
Both are guarded exactly like `/api/test/last-otp` (§3.4).
- `POST /api/test/advance-clock { days?, hours?, minutes? }` increases the offset.
- `POST /api/test/run-sweeper { now? }` runs the sweeper immediately with an optional `now` override, then returns a summary of the tasks it processed.

The Playwright helper `advance(page, { days: 3 })` calls both routes in sequence.

### 6.3 Staging
There is no clock override on staging. For pilot demos, the admin config sets short timers: `auto_approve_days: 0.01` and `clearance_days: 0.01`. The `timers` values are typed as numbers so fractional days are allowed. This change is logged in `platform_config_history` and reverted after the demo.

---

## 7. Ledger property tests

- **Engine:** run the pure ledger engine (the posting builders from [04 §4.2](04-securepay-payments.md)) against an in-memory account map.
- **Generator:** `fast-check` produces random valid event sequences per milestone. Events are:
  - `fund`
  - `release` (with any fee in bps from 0 to 3000)
  - `clear`
  - `payout_init`, followed by `payout_success`, `payout_fail` or `payout_reversed`
  - `refund_init`, followed by `refund_processed` or `refund_failed`
  - a dispute split (any ratio)
- **Constraint:** sequences respect the milestone state machine. The generator filters on `assertTransition`.
- **Properties:**
  1. Every transaction balances: total debits equal total credits.
  2. No `hold:*`, `wallet:*`, `refunds:payable` or `suspense:*` account goes below zero.
  3. Conservation: `cash:paystack + Σ expense = Σ liabilities + Σ revenue`.
  4. Once a milestone is terminal (`released`, `refunded`, `partially_refunded`), `hold:M = 0`.
  5. Replaying any event with the same idempotency key changes nothing.
  6. `toFreelancer + platformFee = gross` for every release, and there are no fractional pesewas.
- **Integration variant:** the same generator runs against local Postgres for 200 runs. It exercises the deferred balance constraint trigger and the negative-balance check constraints.

---

## 8. RLS coverage rule

- **Coverage:** every table and storage bucket in [03 §4](03-data-model.md) has at least one **allow** test and one **deny** test for each relevant role: `anon`, `owner`, `other authenticated`, `participant` where applicable, and `admin` (server reads use the service role, so admin tests check that the client role is still denied).
- **Enforced by:** `supabase/tests/rls/coverage.test.ts` queries `pg_tables` and `storage.buckets`. It fails if a table has no matching test file entry in `rls-manifest.ts`, or if any table has `relrowsecurity = false`.
- **Column grants:** for each client-updatable table, the tests attempt to update every *non-granted* column and expect a failure, e.g. `services.status`, `freelancer_profiles.published` and `notifications.title_key`.
- **Required negative tests:**
  - A client cannot insert into `messages`, `payments`, `ledger_*` or `reviews`.
  - Users cannot read each other's `payout_methods` or `wallets`.
  - Anon cannot read draft services or invite-only jobs.
  - A non-participant cannot read a contract or its files bucket.

---

## 9. Performance and accessibility gates

| Gate | Budget | Enforced by |
|---|---|---|
| LCP on `/`, `/browse/[category]`, `/s/[slug]`, `/f/[handle]` | ≤ 2.5 s (Moto G Power profile with Lighthouse mobile throttling) | Lighthouse CI `assert` (error) |
| Total blocking time | ≤ 300 ms | Lighthouse CI |
| CLS | ≤ 0.1 | Lighthouse CI |
| JS per route (gzip) | ≤ 180 KB first load | `next build` output parsed by `scripts/check-bundle.ts` |
| Image weight | Uploads ≤ 500 KB; thumbnails ≤ 60 KB | Upload tests + Lighthouse `resource-summary` |
| Lighthouse accessibility score | ≥ 95 | Lighthouse CI |
| axe | 0 serious or critical violations on journey screens | `checkA11y()` in every journey spec |
| Small screens | No horizontal scroll at 320 px | Playwright test that sets `viewport.width = 320` on key pages and asserts `scrollWidth <= clientWidth` |
| Tap targets | ≥ 44 × 44 px | Lighthouse plus a spot-check helper |

---

## 10. CI workflow outline (`.github/workflows/`)

| Workflow | Trigger | Steps |
|---|---|---|
| `verify.yml` | every PR and push to `main` | pnpm install (cached), then `pnpm verify` = turbo `typecheck`, `lint`, `test` (unit and property), `build`, then `scripts/check-bundle.ts` |
| `db.yml` | PRs touching `supabase/**`, `packages/db/**`, `packages/server/**` | `supabase start`, then `supabase db reset`, then the RLS tests and the integration tests |
| `e2e.yml` | every PR (smoke: J1, J2 happy paths) and nightly (all journeys, all projects) | `supabase start`, seed, start the Paystack mock, `next build && next start`, Playwright, upload traces and videos on failure |
| `lighthouse.yml` | PRs touching `apps/web/**` | Build, start, Lighthouse CI against 4 pages |
| `keepalive.yml` | daily | Pings the staging Supabase REST endpoint (prevents the 7-day pause, see [02 §1.2](02-architecture.md)) |
| `cron-fallback.yml` | every 10 min, but disabled unless `pg_cron` is unavailable | `curl -X POST -H "Authorization: Bearer $CRON_SECRET" $STAGING/api/cron/sweeper` |

A PR can merge only if `verify`, `db` and the `e2e` smoke are green.

---

## 11. Bug triage severities

| Severity | Definition | Example | Response |
|---|---|---|---|
| **S1 Critical** | Money is lost, duplicated or misallocated; data or PII leaks; a ledger imbalance; a security bypass | A payout sent twice; a card image stored; RLS lets another user read a wallet | Stop merges; fix before anything else; add a regression test; write an incident note in the progress log |
| **S2 Major** | A journey is blocked with no workaround | Cannot fund a milestone with MoMo; OTP never arrives | Fix in the current wave |
| **S3 Minor** | The journey works with a workaround, or there is a visible defect | Wrong copy key; layout break at 360 px | Fix before the phase closes |
| **S4 Trivial** | Cosmetic | Icon misaligned | Backlog; can go into V1.5 |

Bugs are tracked as GitHub issues labelled `v1`, `sev:S1…S4` and `phase:Px`. A phase cannot close with open S1 or S2 bugs.

---

## 12. Regression run (referenced by [00 §9](00-DRIVER.md#9-closing-v1))

Run this before the V1 Close gate, and after any S1 fix:
1. **CI:** `verify`, `db` and the full nightly E2E (all journeys on all 3 projects) are green on `main`.
2. **Lighthouse:** budgets pass on staging, not just in CI.
3. **Real device:** J1 through J8 are run on staging on a mid-range Android phone over a real mobile data connection. Playwright drives Chrome on the phone over CDP, or a tester follows the steps in `e2e/device/README.md`.
   - Use the Paystack test-mode MoMo number and cards.
   - Use Smile ID sandbox identities.
   - Record a screen video of J2 and J5.
4. **Desktop:** J2, J3 and J6 on desktop Chrome.
5. **Reconcile:** run the daily reconcile manually on staging. It must report zero mismatches.
6. **Database checks:**
   - `select * from audit_logs` shows every admin action from the run.
   - `select count(*) from kyc_verifications where …` finds no columns holding images or full ID numbers. This is a schema check plus a grep of the data.
7. **Cost guardrails:** check Supabase usage (database size, egress, storage, MAU) and Vercel usage are within limits. Record the numbers in the progress log.

---

## 13. Test-mode go / no-go checklist (pilot readiness)

| # | Check | Pass when |
|---|---|---|
| G-01 | Journeys J1–J8 green in CI and on a real Android device | §12 is complete |
| G-02 | `expectLedgerBalanced()` and the property tests pass | No failures in 3 consecutive nightly runs |
| G-03 | The RLS coverage test passes and no table has RLS disabled | Green |
| G-04 | Paystack test webhooks (staging) arrive and verify; the duplicate and invalid-signature cases are handled | Logged in `webhook_events` |
| G-05 | Smile ID sandbox: "clear", "face fail" and "spoof" all map correctly | Statuses match [05 §3.2](05-identity-verification.md) |
| G-06 | OTP through Arkesel arrives on MTN, Telecel and AT test phones within 30 s | Three phones verified |
| G-07 | No `TODO_COPY.` keys in the build | `scripts/check-copy.ts` returns 0 |
| G-08 | No test routes in the production build | The build check passes and `curl /api/test/advance-clock` returns 404 on production |
| G-09 | Performance and accessibility budgets met | §9 |
| G-10 | The sweeper runs every 5 min on staging (pg_cron or the fallback) | Last 24 hours show at least 280 runs in the log |
| G-11 | Supabase keepalive is running; the project has not paused | Dashboard |
| G-12 | No open S1 or S2 bugs | The issue tracker |
| G-13 | Legal pages are published (Terms, Privacy, Refund policy, Community guidelines) with a placeholder entity name approved by the user | See [V1-P8](phases/V1-P8-hardening-launch.md) |
