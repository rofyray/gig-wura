# V1-P8 · Hardening, Dashboards and Pilot Launch

> **Version:** V1 · **Status:** ⬜ Not started · **Lanes:** Lead plus auditor agents (W4)
> Read first: [00-DRIVER](../00-DRIVER.md) (§4 gates, §6 DoD, §9 closing V1) · [01 PRD §7 Non-functional](../01-product-requirements.md#7-non-functional-requirements) · [02 Architecture §8 Cost guardrails](../02-architecture.md#8-cost-guardrails-set-up-in-p0-verified-in-p8) · [04 §2.2 Go-live](../04-securepay-payments.md#22-go-live-outside-v1-code-launch-checklist-l-01-to-l-07) · [05 §6 KYC go-live](../05-identity-verification.md#6-go-live-checklist-for-kyc-launch-items-l-08-to-l-11) · [07 Copy deck](../07-copy-deck.md) · [08 Testing](../08-testing-qa.md)

---

## 1. Goal

Make V1 safe, fast and complete enough for a real pilot on staging, using Paystack test mode and the Smile ID sandbox. Build the two dashboards people land on. Publish the legal and trust pages. Run independent audits. Prove journeys J1 to J8 on CI and on a real Android phone. Then close V1 under the [00 §9](../00-DRIVER.md#9-closing-v1) procedure.

**Feature IDs:** BIZ-01, CLT-01, TAX-01 to TAX-03, PLT-01 to PLT-04 and GRO-01. This phase also verifies ACC-08 (data rights, built in P1).

**Out of scope:**
- **Go-live items L-01 to L-11.** These are **post-V1 go-live work, not V1 code.** They are listed here for tracking only (§6).
- Native apps (PLT-06).
- The Twi locale (PLT-08).

---

## 2. Dependencies, gates and ownership

| Item | Detail |
|---|---|
| Depends on | P1 to P7 all ✅ on the status board |
| Gate | **V1 Close** (00 §4), signed off by the user |
| Ownership | The Lead assigns directories per task. Dashboards go to `apps/web/src/app/(app)/dashboard/**`, legal pages to `apps/web/src/app/(public)/legal/**` and `apps/web/src/app/(public)/{how-securepay-works,how-ranking-works,guidelines}/**`, and the PWA to `apps/web/public/**` and `apps/web/src/app/manifest.ts`. Auditor agents are **read-only**: they report findings, and the Lead or a fix lane applies them. |

### 2.1 Parallel auditor plan

These audits are independent and read-only. The Lead runs them **in parallel**. Use subagents with no worktree, or the `Workflow` tool if the user has opted in. Each auditor returns a list of findings in this format: severity, file:line, finding, suggested fix.

| Auditor | Task | Tools |
|---|---|---|
| A-PERF | T07 performance budgets | Lighthouse CI, Next bundle analyzer, Playwright network throttling |
| A-A11Y | T09 accessibility | `@axe-core/playwright`, keyboard walk-through script |
| A-SEC | T10 security and RLS | RLS coverage report, gitleaks, `pnpm audit`, CSP evaluator, import-graph check |
| A-MONEY | T11 money integrity | Ledger property tests, reconcile dry-run on staging, edge-case suite from 04 §11 |
| A-COPY | T12 copy and voice | `curate-with-taste` skill plus its `prose_scan.py`, TODO_COPY scan |
| A-REVIEW | Diff review of the whole V1 | `review-code-changes` skill (or `/code-review` if the user prefers) |

The concurrency cap in 00 §3.1 does not apply to read-only auditors. Fix lanes count as writers.

---

## 3. Product completion tasks

- [ ] **V1-P8-T01 · Client dashboard** · lane: Lead (or an assigned fix lane) · features: CLT-01 · ⏳ Design Gate
  - **Do:** `/dashboard` in client mode has these sections:
    - **"Needs you":** from P5 `listNeedsYou`, covering fund, approve, requirements, offers and requests.
    - **Active contracts:** state, next milestone, amount in SecurePay.
    - **My jobs:** status and proposal counts.
    - **Recent payments:** links to receipts.
    - **Shortcuts:** post a job, browse services, "Tell us what you need" (concierge).
    - **Empty states:** use copy from 07.
  - **Accept:**
    - The first meaningful paint shows "Needs you" in under 2.5 s LCP on Fast 3G.
    - Every item links to the exact place to act.
  - **Test:** E2E dashboard assertions in J2 and J3; Lighthouse in T07.

- [ ] **V1-P8-T02 · Freelancer dashboard and earnings** · lane: Lead or fix lane · features: BIZ-01 · ⏳ Design Gate
  - **Do:** `/dashboard` in freelancer mode has these sections:
    - **"Needs you":** deliveries due, revisions, offers, requirements received.
    - **Active contracts and retainers.**
    - **Proposals:** allowance used, for example "12 of 30 this month".
    - **Application and verification status card:** until approved.
    - **Earnings:** this month, last month and lifetime. Breakdowns by client and by category. "In SecurePay / Clearing / Available" balances from the `wallets` view. A downloadable earnings statement as CSV, with a PDF version in V1.5, covering a selected period with gross, GigWura fee and net per milestone.
  - **Accept:**
    - The earnings figures reconcile with the ledger (`release` postings) for the period.
    - The CSV opens correctly in Excel and Google Sheets: UTF-8 with BOM, and GH₵ amounts written as plain numbers with a currency column.
  - **Test:** integration `earnings.int.test.ts`; E2E J2.

- [ ] **V1-P8-T03 · Legal and trust pages** · lane: Lead · features: TAX-01, TAX-02, TNS-04
  - **Do:** Publish these pages under `(public)`, all written from 07 (§Legal):
    - Terms of Service
    - Privacy Policy (Data Protection Act 2012, Act 843: controller identity, purposes, retention, data subject rights, contact, the DPC registration number placeholder, the KYC processor Smile ID, and that no Ghana Card images are stored)
    - Refund and cancellation policy (no auto-accept, response windows, the processing fee is non-refundable by default, refund timing of up to 10 working days)
    - Community guidelines (from P6 T20)
    - How SecurePay works (never the word "escrow", per D-017)
    - How ranking works (the public formula from P4)

    Each page has a "last updated" date and a version. Show the Act 772 disclosures (business identity, contact, complaints channel) in the footer and on the Terms page. Put placeholders `[[LEGAL_ENTITY_NAME]]`, `[[REG_NO]]` and `[[ADDRESS]]` where the user must supply details (00 §10).
  - **Accept:**
    - There is no lorem ipsum.
    - The placeholders are listed in the launch checklist.
    - `grep -ri escrow apps/web` returns no user-facing matches (code comments that explain the ban are allowed).
  - **Test:** E2E `legal-pages.spec.ts` (render, links, footer present on every public page).

- [ ] **V1-P8-T04 · Data Protection Commission checklist and data rights check** · lane: Lead · features: TAX-01, ACC-08
  - **Do:** Write `docs/ops/dpc-registration.md`, the registration checklist: controller details, the data inventory taken from 03, processors (Supabase, Vercel, Paystack, Smile ID, Resend, Arkesel, Sentry), cross-border transfer notes, retention periods, and a DPO contact. Then verify the P1 data export (JSON of the user's own rows) and the deletion request flow: soft delete, anonymised reviews and messages, and money records retained as the law requires.
  - **Accept:** The export contains no other users' private data. The deletion request is queued for ops and does not hard-delete ledger rows.
  - **Test:** integration `dataRights.int.test.ts`.

- [ ] **V1-P8-T05 · Entity type on receipts and invoices** · lane: Lead · features: TAX-03
  - **Do:** Confirm that receipts for company, NGO and government clients show the neutral note from 07 (`receipts.withholdingNote`). The note says the client is responsible for any withholding tax. Confirm there are no WHT calculations anywhere (D-003).
  - **Accept:** A snapshot test of receipts for each entity type passes.
  - **Test:** unit `receipts.test.ts`.

- [ ] **V1-P8-T06 · PWA: manifest, offline page, install prompt** · lane: Lead · features: PLT-01
  - **Do:**
    - **Manifest:** `manifest.ts` with name, short_name "GigWura", theme colours from the design tokens, and maskable icons at 192 and 512 px.
    - **Service worker:** a minimal one, either Serwist or hand-rolled. It precaches the app shell and the offline page and uses network-first for HTML. **It never caches API, auth or payment routes.**
    - **Offline page:** `/offline` with copy from 07.
    - **Install prompt:** a custom "Add GigWura to your home screen" prompt, shown after the second visit or after a first completed action. It can be dismissed for 30 days.
  - **Accept:** Lighthouse PWA "installable" passes. In airplane mode the user sees the offline page. Paystack and Smile ID flows are never served from the service worker cache.
  - **Test:** E2E `pwa.spec.ts`.

---

## 4. Audits and hardening (parallel auditors)

- [ ] **V1-P8-T07 · Performance budget audit (A-PERF)** · lane: auditor plus fix lane · features: PLT-01, PLT-02
  - **Do:** Run Lighthouse CI on these routes under a Moto G Power profile with Fast 3G:
    - landing
    - browse
    - search results
    - service page
    - public profile
    - job page
    - dashboard
    - Workroom
    - wallet

    Enforce the budgets: LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms, route JS ≤ 180 KB gzipped, and images WebP/AVIF lazy-loaded. Check the 360 px layout on every route. Check that the Paystack and Smile ID scripts load only on their screens. Add `lighthouserc.json` with assertions and a CI job.
  - **Accept:** All routes are within budget, or there is an approved exception in the progress log. CI fails on any regression.
  - **Test:** `lighthouse-ci` job; Playwright `layout-360.spec.ts` (no horizontal scroll on any route).

- [ ] **V1-P8-T08 · Data-saver mode check** · lane: auditor plus fix lane · features: PLT-02
  - **Do:** With `Save-Data: on` or the in-app data-saver toggle, the app should: defer gallery images until tapped, serve thumbnails only, autoplay nothing and prefetch nothing. Measure transferred bytes for J2's browse and service-page steps with and without data-saver.
  - **Accept:** Data-saver cuts transferred bytes on browse and service pages by at least 50%.
  - **Test:** Playwright `data-saver.spec.ts` (network byte counting).

- [ ] **V1-P8-T09 · Accessibility audit (A-A11Y)** · lane: auditor plus fix lane · features: PLT-04
  - **Do:** Run axe on every route in the E2E suite, plus a keyboard-only walk-through of J2 and J3. Check contrast against the tokens, labels on all inputs (including the masked Ghana Card input and the amount inputs), focus order in sheets and dialogs, and tap targets of 44 px or more.
  - **Accept:** Zero serious or critical axe violations. Keyboard walk-throughs complete.
  - **Test:** `a11y.spec.ts` (axe on each route).

- [ ] **V1-P8-T10 · Security and RLS audit (A-SEC)** · lane: auditor plus fix lane · features: cross-cutting
  - **Do:**
    1. **RLS coverage report.** A script lists every table, view and bucket and checks that each has RLS enabled and at least one allowed and one denied test. The report goes in `docs/ops/rls-coverage.md`.
    2. **Grants.** Column `GRANT UPDATE` lists match [03 §4](../03-data-model.md#4-rls-and-grants-matrix).
    3. **Service role import check.** `SUPABASE_SERVICE_ROLE_KEY` is imported only from `server-only` modules. Verify with an import-graph test such as dependency-cruiser.
    4. **Secrets.** Run gitleaks on the full history. Check that no secrets appear in the client bundle (search the build output for `sk_`, `service_role` and the Smile ID key).
    5. **Dependencies.** Run `pnpm audit` and fix high or critical advisories.
    6. **Headers.** Check the CSP and security headers (HSTS, frame-ancestors, referrer-policy) against [02 §6.3](../02-architecture.md#63-other-controls).
    7. **Webhook signatures.** Re-run the signature-failure tests for Paystack, Smile ID and the send-sms hook.
    8. **Rate limits and CAPTCHA.** Check the rate limits and confirm CAPTCHA is on for auth.
    9. **PII scan.** Grep logs and Sentry events from the E2E run for phone numbers, `GHA-` patterns and account numbers.
  - **Accept:** No high-severity findings remain open. The coverage report shows 100% of tables covered.
  - **Test:** `rls-coverage` CI job, `secrets-scan` CI job, `bundle-secrets.test.ts`.

- [ ] **V1-P8-T11 · Money integrity audit (A-MONEY)** · lane: auditor plus fix lane · features: PAY-02 to PAY-10
  - **Do:**
    - Run the P3 ledger property tests with at least 10k random event sequences.
    - Run every edge case in [04 §11](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3) against staging in Paystack test mode, where test mode supports it.
    - Run the reconcile dry run against staging.
    - Confirm the invariants in 04 §4.3 hold on the pilot data.
    - Review every `payments`, `payouts` and `refunds` state change path against the state machines in 03.
  - **Accept:** Zero imbalances. Every edge case has a passing test. The reconcile report is clean.
  - **Test:** the `ledger.property.test.ts` and `edgecases.int.test.ts` suites; `scripts/reconcile-dry-run.ts` output saved to `docs/ops/reconcile-<date>.md`.

- [ ] **V1-P8-T12 · Copy and voice audit (A-COPY)** · lane: auditor plus fix lane · features: cross-cutting (D-012)
  - **Do:**
    - Check that no `TODO_COPY.` keys remain anywhere.
    - Check that every key used in the code exists in `messages/en-GH.json`, and that there are no unused keys (use a script).
    - Run the `curate-with-taste` scanner (`prose_scan.py --format json`) on the strings extracted from `en-GH.json`.
    - Review the results against the voice rules in 07: zero em dashes, no stock negative parallelisms, no forced triads, simple English, a consistent "you" address, GH₵ formatting, and the word "escrow" banned.
    - Any changed copy is rewritten with the skill and recorded back into 07.
  - **Accept:** The scanner reports zero em dashes. Every flagged candidate has been reviewed. Key parity is 100%.
  - **Test:** `copy-keys.test.ts`; scanner report saved to `docs/ops/copy-audit-<date>.md`.

- [ ] **V1-P8-T13 · Cost guardrails, monitoring and keepalive** · lane: Lead · features: cross-cutting
  - **Do:**
    - Verify the following work on staging: Supabase Cron (the `pg_cron` sweeper every 5 minutes and the daily reconcile), the GitHub Actions keepalive and the cron fallback.
    - Check that Sentry gets client and server errors with PII scrubbed, and set alert rules: new issue, webhook 5xx, sweeper failure.
    - Record Supabase usage (database size, storage, egress, MAU) and Vercel usage (invocations, CPU, image transforms) in the progress log.
    - Confirm the SMS daily cap is enforced.
  - **Accept:** The sweeper lag is under 10 minutes over 48 hours. There are no pauses. Usage is under 50% of every free-tier limit.
  - **Test:** a manual check recorded in the progress log, plus the health panel (P7 T15) staying green for 48 hours.

---

## 5. Data, environments and regression

- [ ] **V1-P8-T14 · Pilot seed data** · lane: Lead · features: GRO-01
  - **Do:** `pnpm seed:demo` creates:
    - categories, subcategories and templates (from 03 and the research §7)
    - 1 super admin and 1 support admin
    - the 6 personas from 01 §3 as test accounts. Their credentials go in `scripts/seed-accounts.example.json` and are never stated in chat (00 rules). Their Ghana Card numbers are the mock or sandbox values from 05.
    - 12 published services across the 3 categories, 4 open jobs, and 1 contract in each key state
    - `seed:reset` for staging
  - **Accept:** All seeds are idempotent. Staging can be reset to a known state in under 2 minutes.
  - **Test:** CI runs `seed:demo` twice and asserts the same row counts.

- [ ] **V1-P8-T15 · Staging environment verification** · lane: Lead · features: cross-cutting
  - **Do:** Confirm each of these on staging:
    - The Vercel project env matches [02 §5.1](../02-architecture.md#51-environment-variables-and-secrets-set-in-vercel-project-env--envlocal).
    - The Supabase staging migrations are applied.
    - The Storage buckets and policies exist.
    - The Auth providers are configured: email, Google OAuth and the Send SMS hook pointing at staging.
    - The Paystack test webhook and transfer approval URLs are registered.
    - The Smile ID sandbox callback URL is allow-listed.
    - Resend and Arkesel are in low-volume mode.
    - Regions are set (D-016).
  - **Accept:** A smoke script `scripts/staging-smoke.ts` passes: auth, fund with the MTN test number, the webhook arrives, release, payout in the test transfer, a KYC sandbox clear result, an email delivered, and an SMS delivered to an internal number.
  - **Test:** the smoke script output is saved in the progress log.

- [ ] **V1-P8-T16 · Full E2E regression in CI** · lane: Lead · features: all
  - **Do:** Run journeys J1 to J8 plus the admin specs, the legal, PWA, a11y, layout and data-saver specs in CI, against local Supabase and the Paystack and Smile ID mocks. Run them three times in a row to catch flakes. Quarantine is not allowed for J1 to J8.
  - **Accept:** All green across three consecutive runs.
  - **Test:** `e2e.yml` workflow.

- [ ] **V1-P8-T17 · Real Android device run** · lane: Lead (with the user) · features: PLT-01
  - **Do:** On staging, run J1 to J8 on at least one low or mid-range Android device (Tecno, Infinix or a Samsung A-series) in Chrome. Run J2 and J3 also in Samsung Internet. Run J2 on a desktop browser. Use the MTN test number `0551234987` and the test cards from [04 §10](../04-securepay-payments.md#10-test-mode-and-mocks). Record the results, screenshots and any issues in the progress log.
  - **Accept:** All journeys complete. Any device-specific issue is fixed, or logged as a known issue with the user's agreement.
  - **Test:** a manual run log in `docs/ops/device-run-<date>.md`.

- [ ] **V1-P8-T18 · Ops runbook for the pilot** · lane: Lead · features: ADM-01 to ADM-09
  - **Do:** Write `docs/ops/runbook.md` covering how to work each admin queue and its SLAs, how to decide a dispute, how to handle a stuck payout, how to suspend and release funds, how to run concierge, what to do when the sweeper lags or webhooks fail, and how to rotate secrets.
  - **Accept:** A person new to the system can follow it to approve an application and decide a dispute on staging.
  - **Test:** a dry run with the user or a fresh agent session.

---

## 6. Launch checklists

### 6.1 Pilot launch (V1, staging, test mode)
- [ ] **V1-P8-T19 · Pilot launch checklist complete** · lane: Lead
  - [ ] Legal placeholders filled (entity name, registration, address, support WhatsApp number) or explicitly deferred by the user
  - [ ] DPC registration submitted, or scheduled by the user (outside the code)
  - [ ] Admin accounts created for the ops team. 2FA enabled on their email accounts.
  - [ ] Staging smoke (T15) is green
  - [ ] Health panel green for 48 hours (T13)
  - [ ] Pilot users invited: 20 freelancers and 10 clients (01 §8)
  - [ ] Feedback channel set up (WhatsApp group or form)
  - [ ] A "prototype: payments are in test mode" banner is visible app-wide via `platform_config.flags.maintenance_banner`, using copy key `banners.testMode`

### 6.2 Go-live (**post-V1 go-live, not V1 code**; tracked here so nothing is lost)
| # | Item | Source |
|---|---|---|
| L-01 | Register the business with ORC and upgrade to a Paystack Registered Business | [04 §2.2](../04-securepay-payments.md#22-go-live-outside-v1-code-launch-checklist-l-01-to-l-07) |
| L-02 | Ask Paystack to enable Manual Payouts (settled to balance) | 04 §2.2 |
| L-03 | Move to Vercel Pro before turning on live keys | 02 §1.2 |
| L-04 | Get Paystack's written approval of the marketplace model (never described as escrow) | 04 §2.2, D-014, D-017 |
| L-05 | Live webhook, transfer approval and callback URLs; transfer OTP disabled | 04 §2.2 |
| L-06 | Ghanaian legal opinion under Act 987 | 04 §2.2 |
| L-07 | At least one transfer every 90 days | 04 §2.2 |
| L-08 | L.I. 2523 compliance confirmation for the Smile ID biometric flow | [05 §6](../05-identity-verification.md#6-go-live-checklist-for-kyc-launch-items-l-08-to-l-11) |
| L-09 | Smile ID KYB and Ghana production enablement | 05 §6 |
| L-10 | Smile ID price quote, wallet funded, low-balance alert | 05 §6 |
| L-11 | Production callback allow-listed, keys rotated, `SMILEID_ENV=production` | 05 §6 |

---

## 7. V1 close-out

- [ ] **V1-P8-T20 · Close V1** · lane: Lead · features: n/a
  - **Do:** Follow [00 §9](../00-DRIVER.md#9-closing-v1):
    1. Run the final regression (T16 and T17).
    2. Complete the pilot checklist (T19).
    3. Write the close-out note in the 00 §8 progress log: what shipped, known issues, deferred items and usage figures.
    4. Move deferred V1 items, with their IDs, into [future/V1.5-fast-follow.md](../future/V1.5-fast-follow.md).
    5. Mark every phase ✅ on the status board.
    6. Ask the user to sign off the **V1 Close** gate.
  - **Accept:** The user signs off. Only then does V1.5 scoping open.
  - **Test:** n/a (gate)

---

## 8. Exit criteria (this is the V1 Close gate)

- [ ] T01 to T20 are ticked.
- [ ] Every auditor's findings are resolved, or accepted by the user as known issues.
- [ ] J1 to J8 pass in CI three times in a row and once on a real Android device on staging.
- [ ] The RLS coverage report is 100%. The ledger property tests are clean. The copy audit is clean.
- [ ] Usage on Vercel and Supabase is under 50% of the free limits.
- [ ] The user has signed off V1 Close.
