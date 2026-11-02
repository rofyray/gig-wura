# 09 · Agent Playbook (lane briefs, launching, standards)

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> **This file is for the Lead.** It explains how to brief and launch lanes, the rules every lane follows, and how work is reviewed and merged. Lane IDs, owned directories and waves are defined in [00 §3.2](00-DRIVER.md#32-waves). If this file and the driver ever disagree, the driver wins.

---

## 1. Lane brief template

A lane agent knows only what its brief tells it. Every brief must be self-contained, so paste the whole template, filled in.

```markdown
# Lane brief: <LANE-ID> (<one-line goal>)

**You are** a lane agent building part of GigWura V1 (Ghana freelance marketplace; Next.js 16 on Vercel + Supabase). The Lead coordinates; you own only the paths below.

## Goal
<2–4 sentences: what exists when you are done, in user terms and system terms.>

## Tasks
Phase file: docs/prd/phases/<file>.md. Your tasks: every task whose `lane:` is <LANE-ID> (list: <V1-Px-Tnn, …>).
Tick nothing yourself; report which tasks you believe meet their **Accept** + **Test** lines.

## Read first (in order)
1. docs/prd/00-DRIVER.md §1 (ground rules), §5–§6 (task format, Definition of Done)
2. docs/prd/03-data-model.md (sections: <list>)
3. <domain docs: 04 / 05 / 07 sections>
4. docs/prd/09-agent-playbook.md §4–§7 (standards, conflicts, copy)
5. docs/prd/08-testing-qa.md (sections: <list>)

## You own (may create/edit)
<glob list from 00 §3.2>
+ new migration files named `YYYYMMDDHHMM_<lane>_<what>.sql` (append-only)
+ new message keys under the `<namespace>.*` namespace in a lane fragment `apps/web/messages/fragments/<lane>.json`
+ tests next to your code and `e2e/<lane>-*.spec.ts`

## You must NOT edit
packages/shared/**, packages/db/** (schema), existing migrations, apps/web/messages/en-GH.json, apps/web/src/ui/** (design system), other lanes' paths, docs/prd/** (except appending to the "Notes from lanes" section of your phase file).

## Interfaces
- You may call: <services/functions from other packages, with signatures>
- You must expose: <functions/actions/routes other lanes will call, with signatures>
- Shared contracts: types/enums/state machines from `@gigwura/shared`, tables from `@gigwura/db`.

## Need a shared/db change?
Stop that piece of work and send the Lead a change request: **what** (exact type/column/enum), **why**, **who else is affected**. Continue with other tasks meanwhile. Never fork or locally redefine a shared type.

## Testing required
<unit / property / RLS / integration / E2E spec names from the tasks>. All must pass locally with `pnpm verify` and `pnpm test:db` (local Supabase). E2E with `pnpm e2e --grep <tag>`.

## Branch / worktree
Work on branch `v1/<lane-id-lowercase>` in your own worktree. Commit often with the convention in 09 §4.7. Do not merge to main, do not push to main, do not rebase other branches.

## Report back (final message, ≤ 250 words)
1. Tasks you believe are done (IDs) and the tests proving each
2. Tasks not done / partially done and why
3. Change requests for shared/db (if any)
4. New copy keys added (namespace + count) and any `TODO_COPY.` keys left
5. Risks, assumptions, [U] items you confirmed or could not confirm (with evidence)
6. Branch name and last commit hash
```

### 1.1 Filled example: L-PAY

```markdown
# Lane brief: L-PAY (SecurePay backend: Paystack, ledger, release, clearance, payouts, refunds)

**You are** a lane agent building part of GigWura V1 (Ghana freelance marketplace; Next.js 16 on Vercel + Supabase). The Lead coordinates; you own only the paths below.

## Goal
Clients can fund a milestone through Paystack (MoMo, card, bank transfer) and that money is recorded in a double-entry ledger as held in SecurePay. Approval releases the amount minus the platform fee to the freelancer's clearing balance; clearance makes it available; payouts go to MoMo/bank through Paystack Transfers; refunds and dispute splits post correctly. Webhooks are the source of truth, everything is idempotent, and the sweeper drives all timers.

## Tasks
Phase file: docs/prd/phases/V1-P3-payments-securepay.md. Your tasks: every task with `lane: L-PAY` (backend tasks; UI tasks marked ⏳ Design Gate are out of scope for now).

## Read first
1. docs/prd/00-DRIVER.md §1, §5–§6
2. docs/prd/03-data-model.md §2.5, §2.6, §2.9, §3.7–§3.10, §4 (money rows)
3. docs/prd/04-securepay-payments.md (all)
4. docs/prd/09-agent-playbook.md §4–§7
5. docs/prd/08-testing-qa.md §3.1, §3.2, §6, §7, §5 (J2, J5 ledger assertions)

## You own
packages/server/src/{ledger,securepay,payouts,paystack,scheduler}/**
apps/web/src/server/payments/**
apps/web/src/app/api/{webhooks/paystack,paystack,cron}/**
e2e/mocks/paystack.ts, scripts/webhook-simulator.ts, scripts/reconcile-dry-run.ts
new migrations `YYYYMMDDHHMM_l-pay_*.sql` (ledger triggers/constraints, task indexes, pg_cron schedule)
message keys under `securepay.*`, `wallet.*`, `payouts.*`, `errors.payment.*` in apps/web/messages/fragments/l-pay.json

## You must NOT edit
packages/shared/**, packages/db/** schema, existing migrations, en-GH.json, apps/web/src/ui/**, contracts engine (packages/server/src/contracts/**, owned by L-CON later), docs/prd/**.

## Interfaces
- You may call: `@gigwura/shared` (`fees.ts`, `money.ts`, state machines), `@gigwura/db` tables, `packages/server/src/notify` `notify(tx, userId, type, params, opts)` (L-MSG; if not merged yet, call the stub in `packages/server/src/notify/stub.ts` created in P0), `clock.now()`.
- You must expose (used by L-SRV, L-CON, L-TRUST, L-ADM-B):
  - `startFunding(tx, userId, milestoneId) -> { accessCode, reference, breakdown }`
  - `applyChargeSuccess(reference)` (idempotent)
  - `releaseMilestone(tx, milestoneId, actor: 'client'|'auto'|'admin')`
  - `refundMilestone(tx, milestoneId, amountPesewas, reason, actor)`
  - `applyDisputeSplit(tx, milestoneId, { toFreelancerPesewas, toClientPesewas, decidedBy, disputeId })`
  - `createPayouts(userId, trigger)` / `runPayout(payoutId)`
  - `addPayoutMethod(userId, input)` (resolve + recipient + hash)
  - `enqueueTask(tx, type, refId, runAt, seq?)` and the sweeper dispatcher registry `registerTask(type, handler)` so other lanes add task handlers without editing your files.
  - Server actions: `fundMilestoneAction`, `getFundingStatus`, `addPayoutMethodAction`, `withdrawAction`.

## Need a shared/db change?
Send the Lead a change request. Known likely ones: extra `task_type` values (e.g. `run_payout_retry_same_ref`), `suspense` handling columns.

## Testing required
- Unit: fees (`bpsOf` rounding table), posting builders.
- Property: 08 §7 (all 6 properties, 1000 runs pure, 200 runs DB).
- Integration: every edge case in 04 §11 as its own test; webhook signature valid/invalid/duplicate; transfer approval URL; sweeper idempotency (run twice, same result).
- E2E: J2 (money parts), J5 (refund/split money parts) using the Paystack mock; scenarios from 08 §3.1.

## Branch / worktree
`v1/l-pay`.

## Report back
(As template.) Also include: the captured Paystack test-mode transfer-approval payload shape (04 §6.3 [U]) and whether MoMo resolve works in test mode (04 §6.1 [U]).
```

---

## 2. Ready-to-paste briefs (fill the brackets from the phase file, then paste into the template)

Each brief below gives the template's **Goal**, **Read first (sections)**, **Interfaces** and **Testing** fields. The **Owned paths** always come from [00 §3.2](00-DRIVER.md#32-waves). Combine them with the template in §1.

### 2.1 L-AUTH (W1): auth, users, modes, application state machine
- **Goal:**
  - Users can sign up and sign in with phone OTP (Supabase Auth plus the Send SMS Hook to Arkesel), email and password, or Google.
  - A `users` row is created by trigger. Users choose client or freelancer mode and can switch.
  - Client and freelancer profiles are persisted with the correct column grants.
  - Freelancer applications move through the state machine (submit, resubmit). Suspension is enforced in the server-action wrapper.
- **Read first:** 02 §1.3, §6.1, §7; 03 §2.1, §3.1, §4 (users, profiles rows); 07 (namespaces `auth.*`, `onboarding.*`, `errors.auth.*`); 08 §3.4, §4.
- **May call:** `@gigwura/shared` schemas; `notify()` (stub until L-MSG merges); the rate limiter in `packages/server/src/safety/rateLimit.ts`. That file is created in P0. Later it belongs to L-TRUST, and L-AUTH only calls it.
- **Must expose:**
  - The `action()` wrapper's session loader `getSessionUser()`
  - `requireMode('client'|'freelancer')`
  - `submitApplication(userId)`
  - `isSuspended(userId)`
  - `/api/hooks/send-sms` (Standard Webhooks signature, daily cap, `sms_log`)
- **Testing:**
  - Unit: phone normalisation to `+233`; the profile-completeness guard.
  - RLS: users, client and freelancer profiles, portfolio items (allow and deny, column grants).
  - Integration: send-sms hook (bad signature, over cap); application transitions.
  - E2E (backend-only parts): the sign-up OTP flow through test OTPs.

### 2.2 L-KYC (W1): Ghana Card verification backend
- **Goal:**
  - A `KycProvider` adapter with `smileid` and `mock` drivers.
  - `startVerification` creates the record, mints the Smile ID token and returns it.
  - The webhook route verifies the signature, strips images and maps results to our statuses.
  - Name matching, duplicate-ID blocking, the retry policy and manual review hooks.
  - Credential submission and review services (ICAG, ACCA and others). Restricted-subcategory checks.
- **Read first:** 05 (all); 03 §2.2, §3.13; 02 §6.3 (PII); 07 `kyc.*`; 08 §3.3, §4.1.
- **May call:** `notify()`; the safety event logger; the `HASH_PEPPER` HMAC helper in `@gigwura/shared/crypto` (server).
- **Must expose:**
  - `startVerification(userId, input)`
  - `markSubmitted(verificationId, providerJobId)`
  - `applyKycResult(result)`
  - `getMyVerificationStatus(userId)`
  - `submitCredential(userId, input)`
  - `reviewCredential(adminId, id, decision)`
  - `hasBadge(userId, badge)`
  - `assertSubcategoryAllowed(userId, subcategoryId)`
- **Testing:**
  - Unit: name matching; the result-mapping table (05 §3.2); the log redaction filter.
  - Integration: mock-driver outcomes for every last digit 0 to 7; webhook signature valid and invalid; the duplicate-ID index.
  - **Mandatory:** an "image never persisted" test. Feed the webhook a payload with image URLs, then assert that no column or log contains them.

### 2.3 L-PAY (W1)
See §1.1.

### 2.4 L-MSG (W1): messaging and notifications backend
- **Goal:**
  - Conversations: pair and contract kinds.
  - A `send_message` server action that runs off-platform masking before it inserts.
  - Realtime-ready message and notification rows.
  - `notify()` writes the in-app notification plus `notification_outbox` rows in the same transaction.
  - An outbox drainer task with email (Resend or console) and SMS (Arkesel or console) adapters, respecting `notification_prefs` and the SMS daily cap.
  - Unread counts and `message_reads`.
- **Read first:** 03 §2.7, §4 (messages and notifications rows); 02 §3 (principle 1, outbox); 07 `messages.*`, `notifications.*` and the email and SMS templates section; 08 §5 J7.
- **May call:**
  - `registerTask('drain_outbox', handler)` from the L-PAY scheduler. If it isn't merged yet, use the P0 scheduler interface stub.
  - The masking function `maskContactInfo(text)` from `@gigwura/shared/safety`. It is created in P0, and L-TRUST tunes its patterns later through the Lead.
- **Must expose:**
  - `notify(tx, userId, type, params, { sms?: boolean })`
  - `getOrCreatePairConversation(a, b, context)`
  - `getContractConversation(contractId)`
  - `sendMessage(senderId, conversationId, body, attachments)`
  - `markRead(userId, conversationId)`
  - `setHasContract(a, b)`
- **Testing:**
  - Unit: the masking table (08 J7 step 2 cases); template rendering.
  - RLS: conversations, messages, message reads, notifications.
  - Integration: the outbox drain honours preferences and the cap; a blocked user can't message; the rate limit.
  - E2E: J7 backend assertions.

### 2.5 L-ADM-A (W1): admin shell, config, taxonomy, audit
- **Goal:** an `/admin` area guarded by `app_metadata.role = 'admin'` and its scopes, using the unstyled primitive kit. It includes:
  - a layout and navigation
  - a `requireAdmin(scope)` server guard
  - an audit-log writer and viewer
  - a `platform_config` editor (versioned, with the reason required on every change)
  - flags
  - a taxonomy editor for categories, subcategories and templates
  - `scripts/create-admin.ts`
- **Read first:** 03 §2.3, §2.9 (audit logs), §4; 02 §6.1; 07 `admin.*`; the V1-P7 phase file (P7a tasks).
- **Must expose:**
  - `requireAdmin(scope)`
  - `writeAudit(tx, actor, action, target, before, after, reason)`
  - `getConfig()` (cached for 30 s, read on the server)
  - the admin layout slots that L-ADM-B fills: `/admin/queues/*`, `/admin/payments/*`, `/admin/concierge/*`
- **Testing:**
  - Integration: non-admins get 403 on every admin route and action; every config change creates a history row and an audit row.
  - E2E: an admin edits the fee and a new contract snapshots the new value.

### 2.6 L-ONB (W2, after the Design Gate): P1 and P2 UI
- **Goal:** all user-facing screens for:
  - sign-up, sign-in, OTP and password reset
  - mode choice
  - client onboarding
  - freelancer onboarding and the profile editor (with completeness meter, portfolio upload and client-side compression)
  - application status
  - the public freelancer profile `/f/[handle]`
  - the verification flow (consent, details, Smile ID SDK sheet, checking, result screens)
  - credentials

  Screens use only `apps/web/src/ui` components and copy from 07.
- **Read first:** design system docs in `apps/web/src/ui/README.md`; 07 `auth.*`, `onboarding.*`, `profile.*`, `kyc.*`; 05 §3.1; 01 J1; 08 §1.1, §9.
- **May call:** the actions exposed by L-AUTH and L-KYC (§2.1, §2.2).
- **Testing:** E2E J1 in full; `checkA11y` on every screen; the 320 px no-scroll test; an upload compression test.

### 2.7 L-SRV (W2): services catalogue and checkout
- **Goal:**
  - The service editor: tiers, monthly billing, requirements form builder, gallery and moderation submission.
  - The public service page `/s/[slug]`.
  - Tier selection, then a checkout screen showing the fee breakdown, then the Paystack popup, then the confirming state, then the requirements form.
  - "Request a quote" and custom-offer entry points that call L-CON later. Use the offer stub until then.
  - "My services" management: pause, archive, edit and re-review.
- **Read first:** 03 §2.4 (services), §3.2; 04 §3, §5.2; 07 `services.*`, `checkout.*`, `securepay.*`; 01 J2, J4 (purchase parts).
- **May call:**
  - L-PAY `startFunding` / `fundMilestoneAction` / `getFundingStatus`.
  - `createContractFromServiceOrder(tx, clientId, serviceId, tierKey)`. This is owned by L-CON. Until L-CON exists, L-SRV implements it in `packages/server/src/services/order.ts` against the 03 contract shape, and L-CON adopts it by moving it on the Lead's instruction.
- **Testing:** E2E J2 steps 1–3 and the purchase part of J4; unit tests for tier validation; RLS for service drafts and `service-media` bucket uploads.

### 2.8 L-JOB (W2): jobs and proposals
- **Goal:**
  - A job post wizard with templates, budget kinds, contract type, visibility, location and language preferences, attachments, and submission for review.
  - The client's job management screens.
  - The freelancer job feed and job page `/j/[id]`.
  - Proposal submission with the allowance, the per-job cap and the fee preview.
  - The client's proposal list: shortlist, decline with a reason, message, "send offer".
  - Freelancer proposal management: edit and withdraw.
  - Invites.
- **Read first:** 03 §2.4 (jobs, job invites, proposals, allowances), §3.3, §3.4; 07 `jobs.*`, `proposals.*`; 01 J3 steps 1–4.
- **May call:** L-MSG `getOrCreatePairConversation`; the L-CON `createOffer` stub; L-KYC `assertSubcategoryAllowed`.
- **Testing:** E2E J3 steps 1–4; integration tests for the allowance reset (task `reset_allowances`) and cap enforcement under concurrency (two simultaneous proposals at cap − 1); RLS for jobs, invites and proposals.

### 2.9 L-DIS (W2): discovery, search and concierge
- **Goal:**
  - The landing page sections that need data.
  - Category and subcategory pages.
  - Search (Postgres FTS plus trigram typeahead) across services, freelancers and jobs.
  - Filters: category, price, delivery, rating, verified, credential, language, region, availability.
  - Sorting, plus the public "How ranking works" page with the transparent formula.
  - Snapshot refresh triggers.
  - The concierge request form (works for guests) and the shortlist page.
  - SEO metadata on public pages.
- **Read first:** 03 §1 (search), §2.4, §5; 07 `browse.*`, `search.*`, `concierge.*`, `ranking.*`; the V1-P4 ranking formula section; 01 J6; 08 §9.
- **Must expose:** `searchServices(params)`, `searchFreelancers(params)`, `searchJobs(params)`, `refreshSnapshots(userId)`, `createConciergeRequest(input)`.
- **Testing:** unit tests for the ranking formula; integration tests for search relevance (seeded fixtures with expected top results) and filter combinations; Lighthouse budgets on browse and search pages; E2E J6 steps 1–2.

### 2.10 L-CON (W3): contracts engine, Workroom, chat UI, wallet UI
- **Goal:**
  - Offers (create, accept, decline, withdraw, expire).
  - Contracts from every source.
  - Milestone and cycle lifecycle orchestration: submit delivery, request revision, approve (calling L-PAY `releaseMilestone`), auto-approve and reminder task handlers.
  - Retainer cycles: `open_cycle`, `remind_funding`, pause, resume, cancel with notice.
  - Ending a contract.
  - The activity log and requirements deadline.
  - The Workroom UI tabs (messages, files, milestones and payments, deliveries, activity).
  - The inbox and chat UI on Realtime.
  - The wallet page (balances, payout methods, withdraw, history, receipts).
- **Read first:** 03 §2.5, §3.5–§3.7; 04 §5, §6.1, §8; 07 `offers.*`, `contracts.*`, `workroom.*`, `messages.*`, `wallet.*`; 01 J2–J4; 08 §6.
- **May call:** everything L-PAY exposes; L-MSG `notify`, `sendMessage`, `getContractConversation`, `setHasContract`; `registerTask`.
- **Must expose:** `createOffer`, `acceptOffer`, `createContractFromServiceOrder` (adopted from L-SRV), `submitDelivery`, `requestRevision`, `approveMilestone`, `pauseRetainer`, `resumeRetainer`, `cancelRetainer`, `endContract`.
- **Testing:** E2E J2, J3 and J4 in full; integration tests for every 03 §3.6–§3.7 transition, legal and illegal; tests that task idempotency holds.

### 2.11 L-TRUST (W3): reviews, cancellations, refunds, disputes, safety
- **Goal:**
  - Double-blind reviews with publishing on window close, replies and reporting.
  - Contract requests (cancel or refund) with response windows and escalation. Nothing is ever auto-accepted.
  - Disputes: open, respond, admin decision, which calls L-PAY `refundMilestone` or `applyDisputeSplit`.
  - Reports and blocks. Tuning the masking patterns, through the Lead.
  - The warning and suspension service, plus the suspension screen.
  - Anti-scam banners and the community guidelines page.
- **Read first:** 03 §2.8, §3.10–§3.12; 04 §7; 07 `reviews.*`, `requests.*`, `disputes.*`, `safety.*`, `suspension.*`; 01 J5, J7, J8.
- **Must expose:** `submitReview`, `replyToReview`, `openRequest`, `respondRequest`, `escalateRequest`, `openDispute`, `respondDispute`, `decideDispute` (admin), `report`, `block`, `suspendUser`, `reinstateUser`.
- **Testing:** E2E J5, J7 and J8 in full; integration tests for review sealing and publishing, escalation timers, and fund freeze during a dispute; RLS for reviews, disputes, reports and blocks.

### 2.12 L-ADM-B (W3): admin queues
- **Goal:** queues and detail views, each action audited:
  - **Applications:** approve, request changes or reject, with reason codes.
  - **Verification:** KYC manual review and credentials.
  - **Moderation:** services, jobs, reported content.
  - **Disputes:** evidence timeline and decision form.
  - **Payments ops:**
    - funding pending
    - payouts on hold, failed or deferred, with release, retry and hold actions
    - refunds needing attention
    - reconcile mismatches
    - suspense entries
    - the payments-health page
  - **Concierge pipeline:** assign, shortlist, send.
  - **Users:** search, view, suspend, reinstate, notes.
- **Read first:** 03 (queue indexes §5); 04 §4.3, §11; 05 §3.2, §5; 07 `admin.*`; the V1-P7 phase file (P7b tasks); 01 J1 step 6, J5 step 3, J6 step 2, J8.
- **May call:** L-TRUST `decideDispute`, `suspendUser`, `reinstateUser`; L-KYC `reviewCredential`, `applyKycResult` (manual); L-PAY payout and refund admin operations; L-ADM-A `requireAdmin` and `writeAudit`.
- **Testing:** E2E admin steps inside J1, J5, J6 and J8; a 403 test for every action without the right scope; an audit-row assertion for every mutation.

### 2.13 P8 auditor briefs (read-only, W4; they report findings and do not edit)
Run these in parallel. They don't count against the writer cap. Each returns a findings list ranked by severity (08 §11), with file and line references and a suggested fix. The Lead turns the findings into tasks.

| Auditor | Brief |
|---|---|
| **Performance** | Build the production app. Run Lighthouse CI on the 4 budget pages (08 §9) with mobile throttling, and parse `next build` output for route JS sizes. Check that the Smile ID SDK and the Paystack inline script load only on their own routes. Check images use pre-sized thumbnails, ISR is used on public pages, and Realtime subscriptions are scoped and cleaned up. Report regressions against the budgets. |
| **Accessibility** | Run axe on every journey screen at 360 px and 1280 px. Do a keyboard-only pass of J1, J2 and J3. Check focus order, visible focus, labels, error association, colour contrast in light and dark, tap targets of 44 px or more, `prefers-reduced-motion`, and screen-reader names for icons, badges and money amounts (e.g. "GH₵ 1,529.25" read correctly). Report against WCAG 2.2 AA. |
| **Security and RLS** | Read every migration and confirm RLS is on for every table and that column grants match 03 §4. Run the RLS coverage test. Grep for service-role imports outside `packages/server` and `lib/supabase/admin.ts`. Check webhook signature checks, the test-route guards (08 §3.4), CSP, rate limits, PII redaction and the "no card images" rule. Check money mutations happen only on the server, inside transactions. Use the `security-review` skill or `review-code-changes` for the diff since P0. Report S1 and S2 findings first. |
| **Copy** | Diff every key in `en-GH.json` against 07. Find `TODO_COPY.` keys and inline strings in TSX (the `scripts/check-copy.ts` output). Run the `curate-with-taste` scanner (`scripts/prose_scan.py`) over 07 and the message file. Check voice rules (07 §1): no em dashes, simple English, no "escrow", money and time formats. Report mismatches and suggested replacements, but don't write new copy. The Lead asks for any new copy through §7. |

---

## 3. Launching lanes

### 3.1 Subagent in a worktree (default)
Use the `Agent` tool with these settings:
- `subagent_type: "general-purpose"`
- `isolation: "worktree"`
- `run_in_background: true`
- `description: "<LANE-ID> <short goal>"`
- `prompt`: the filled brief from §1

The Lead continues coordinating and gets a notification when the lane finishes. **Never** predict or fabricate a lane's result before the notification arrives. Follow-ups go to the same agent with `SendMessage`, so its context is kept.

### 3.2 Separate session (for long or watched lanes)
In the desktop app, start a session (initiation `user_asked` when the user asked for sessions, or a proposal card otherwise) with `use_worktree: true`. The brief goes in as the session prompt. Use this for L-PAY and L-CON if the user wants to watch or steer them. The Lead reads the session's report and **checks the branch diff** before treating the work as done.

### 3.3 Workflow tool (only with explicit opt-in)
Use the `Workflow` tool only if the user has opted into multi-agent orchestration, for example by saying "ultracode" or "use a workflow". Good uses:
- the P8 auditor fan-out followed by a verify loop
- the review-and-verify pass on large diffs

Without opt-in, describe what a workflow would do and ask first.

### 3.4 Concurrency and pacing
- **At most 5 writer lanes at once** (00 §3.1). Auditors and reviewers don't count.
- Start a wave's lanes in one message so they run in parallel.
- Before launching, check that each lane's dependencies are merged on `main` (00 §3.2 "Starts when").
- If two lanes report done together, merge in dependency order (00 §3.3).

---

## 4. Coding standards

1. **TypeScript strict.** `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on. **No `any`**; use `unknown` and narrow it. Use `satisfies` for config objects.
2. **Server-only code.** Anything that touches secrets, the service role, Drizzle or Paystack starts with `import 'server-only'`. Client components never import from `packages/server`.
3. **Validate at every boundary.** Server actions, route handlers, webhook payloads and cron inputs are all parsed with Zod schemas from `@gigwura/shared`. Never trust client-sent amounts. Recompute them on the server.
4. **Money.** Use only `@gigwura/shared/money` and `fees`: integer pesewas, `bpsOf`, and `formatGHS` for display. **No floats, no `toFixed` on money, no `Number(x) * 100` outside `toPesewas`.**
5. **Time.** Server domain code uses `clock.now()`, never `new Date()` (lint rule). Display times in `Africa/Accra`.
6. **Errors.** Throw `DomainError(code)`. The action wrapper maps codes to copy keys `errors.<area>.<code>`. Never show raw error messages to users.
7. **Commits.** Use Conventional Commits with the lane scope, for example `feat(l-pay): apply charge success idempotently [V1-P3-T05]`. Include the task ID in square brackets.
8. **Copy.** No user-facing string literals in TSX or server responses. Use `useTranslations('<namespace>')` or `getTranslations`. ESLint (`react/jsx-no-literals` scoped to `apps/web/src/app/**` and `components/**`) and `scripts/check-copy.ts` enforce this.
9. **Accessibility.**
   - Every interactive element is a real button or link, or has the right role.
   - Inputs have labels.
   - Errors are linked with `aria-describedby`.
   - Use icons plus text, never colour alone.
   - Respect `prefers-reduced-motion`.
   - Minimum tap target is 44 px.
10. **File naming.**
    - `kebab-case` for files and folders.
    - `PascalCase` for React components.
    - Tests sit next to the code (`*.test.ts`, `*.int.test.ts`, `*.property.test.ts`). E2E specs go in `e2e/`.
    - Server actions go in `apps/web/src/server/<domain>/actions.ts`.
11. **Database access.**
    - Use Drizzle on the server.
    - Every multi-row money or state change runs in `db.transaction` with `FOR UPDATE` locks.
    - Use conditional `UPDATE … WHERE state = $from` and check `rowCount`.
    - No raw SQL strings except in migrations and the sweeper dequeue query.
12. **Performance.** Server components by default; `"use client"` only where needed. Load heavy third-party scripts (Paystack, Smile ID) dynamically on their own routes. Paginate every list at 25 items.
13. **Logging.** Write structured JSON logs through `packages/server/src/log.ts`, which applies the redaction filter (05 §2 rule 5). Never log tokens, OTPs, ID numbers, account numbers or full phone numbers.

### 4.1 PR checklist (the lane runs this before reporting done; the Lead re-checks)
- [ ] `pnpm verify` and `pnpm test:db` pass locally.
- [ ] The E2E specs for my tasks pass: `pnpm e2e --grep <lane>`.
- [ ] No edits outside my owned paths: `git diff --stat main...HEAD` reviewed.
- [ ] New migrations are append-only, timestamp-named, and re-runnable on a fresh `supabase db reset`.
- [ ] RLS is enabled with allow and deny tests for every new table, bucket and column grant.
- [ ] No `any`, no inline copy, no `TODO_COPY.` left (or listed in the report), no secrets, no PII in logs.
- [ ] Money changes are covered by the ledger property tests and `expectLedgerBalanced()`.
- [ ] Screens checked at 320 px and 360 px with `checkA11y` (UI lanes only).
- [ ] The report-back section is complete.

---

## 5. Review protocol

1. **The Lead reviews** every lane diff before merging. It checks scope (owned paths), the Definition of Done (00 §6) and the task acceptance criteria.
2. **Independent review is mandatory** for any diff touching:
   - money: `ledger`, `securepay`, `payouts`, `paystack`, refunds, dispute decisions
   - auth and RLS: migrations with policies, the send-sms hook, the admin guard
   - KYC and PII

   Run the `review-code-changes` skill, or `/code-review` if the user prefers, against the lane branch. Give the reviewer the diff, not the Lead's conclusion. Fix every confirmed finding before merging.
3. **Security pass:** for W3 and P8, run the `security-review` skill on the cumulative diff.
4. **Record the outcome:** each merge gets a line in the progress log (00 §8): lane, tasks, reviewer verdict, follow-ups.

---

## 6. Conflict avoidance

| Shared surface | Rule |
|---|---|
| Owned directories | A lane writes only to its paths in 00 §3.2. Anything else goes through the Lead. |
| `packages/shared`, `packages/db`, existing migrations | **Lead only** after P0. Lanes send change requests (template §1). |
| New migrations | Append-only files named `YYYYMMDDHHMM_<lane>_<what>.sql`. Never edit a merged migration. Create indexes `concurrently`, outside a transaction, only where the migration tooling allows it. Otherwise use plain `create index if not exists`. |
| Indexes (`create index`) | Each lane adds indexes in its own migration. If two lanes need the same index, the Lead keeps one and drops the duplicate at merge. |
| Message catalogue | Lanes **never** edit `apps/web/messages/en-GH.json`. They add keys to `apps/web/messages/fragments/<lane>.json`, only under their own namespaces (listed in each brief). `scripts/merge-messages.ts` merges the fragments into `en-GH.json` at build time and fails on duplicate keys. The Lead runs it and commits the result at merge. |
| Sweeper tasks | Lanes register handlers with `registerTask(type, handler)` in their own files. New `task_type` enum values come through a Lead change request. |
| Design system (`apps/web/src/ui`) | Read-only for lanes. If a component is missing, request it from the Lead. |
| `e2e/fixtures/personas.ts`, `scripts/seed-test.ts` | Lead-owned. Lanes extend fixtures in `e2e/fixtures/<lane>.ts`. |

---

## 7. Copy workflow

1. **All copy comes from [07-copy-deck.md](07-copy-deck.md).** Lanes copy the keys and strings into their fragment file exactly as written.
2. **Missing copy:**
   1. Add a placeholder key prefixed `TODO_COPY.` (for example `TODO_COPY.wallet.splitPayoutNotice`), using English placeholder text.
   2. List it in the report.
   3. The Lead writes the real copy with the **`curate-with-taste` skill** (Write mode, using the voice frame in 07 §1).
   4. The Lead runs the skill's scanner: `python3 <skill-dir>/scripts/prose_scan.py apps/web/messages/en-GH.json --format json`, and fixes any em dashes, stock negative parallelisms or forced triads.
   5. The Lead adds the string to 07, then replaces the placeholder.
3. **Copy rules lanes must not break:**
   - Never use the word "escrow" (D-017).
   - Money is always shown with `formatGHS`.
   - Never change the meaning of legal, fee or refund copy.
4. **Before V1 Close:** the copy auditor (§2.13) and `scripts/check-copy.ts` must both pass.

---

## 8. When a lane is blocked

| Blocker | What the lane does | What the Lead does |
|---|---|---|
| Needs a shared type, enum or column | Sends a change request and continues with other tasks | Applies it on `main`, tags it, tells the lane to rebase |
| A dependency lane isn't merged yet | Codes against the P0 stub or interface (each exposed function has a typed stub in P0), and writes the test with a mock | Prioritises merging the dependency |
| Missing external credentials (Paystack or Smile ID keys, Arkesel) | Uses the mock or console driver; marks real-provider checks as pending in the report | Asks the user (00 §10) |
| A **[U]** fact turns out false (e.g. MoMo resolve doesn't work) | Records the evidence, takes the documented fallback, notes it in the report | Updates the domain doc (04 or 05) and the decisions log if needed |
| The design is unclear (UI lanes) | Builds with the documented component, leaves a `// DESIGN-Q:` note and lists it in the report | Asks the user or the designer |
| A conflict with another lane's paths | Stops touching that file and reports it | Reassigns ownership or makes the change themselves |
| Test flakiness | Fixes the root cause (await states, not timeouts). Never adds retries to make a test pass. | Rejects the merge if a spec is flaky three times in a row |
| Anything else for more than 30 min | Reports early with what was tried | Decides, records it, unblocks |
