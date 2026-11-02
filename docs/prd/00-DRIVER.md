# 00 · DRIVER: GigWura V1 Implementation Runbook

> **This is the main file.** The lead coding agent (the "Lead") reads this first, keeps it up to date, and drives the build until every V1 box is ticked.
> Everything else in `docs/prd/` supports this file.

---

## 0. Read order (for the Lead and every lane agent)

1. **This file**: the plan, the rules and the status board.
2. [01-product-requirements.md](01-product-requirements.md): what V1 is and the decisions log.
3. [02-architecture.md](02-architecture.md): stack, hosting, repo layout, environments and cost guardrails.
4. [03-data-model.md](03-data-model.md): Postgres tables, state machines and Row Level Security. **This is the contract between lanes.**
5. The domain doc for your lane:
   - [04-securepay-payments.md](04-securepay-payments.md)
   - [05-identity-verification.md](05-identity-verification.md)
   - [07-copy-deck.md](07-copy-deck.md)
   - [06-design-system.md](06-design-system.md): tokens, signature components (stamps, category bands, milestone bar, money card, chat set), the component kit (BoardUI on React Aria), app shell and screen patterns. **Every UI task reads it.**
6. Your phase file in [phases/](phases/).
7. [08-testing-qa.md](08-testing-qa.md): the test strategy and end-to-end (E2E) journeys.
8. [09-agent-playbook.md](09-agent-playbook.md): how lanes are briefed, conventions and coding standards.

Future work is in [future/](future/). **Do not build anything from `future/` while V1 is open.**

---

## 1. Ground rules (non-negotiable)

1. **V1 scope only.** If a feature ID is not listed in a V1 phase file, it is not built. If a lane finds that something is needed but missing, it raises it with the Lead. The Lead decides and records the decision in [01 §2](01-product-requirements.md#2-decisions-log).
2. **Contracts first.** The DB schema and migrations live in `packages/db` + `supabase/migrations`; types, Zod schemas, state machines and money helpers live in `packages/shared`. Only the Lead, or a lane the Lead has explicitly given the task, edits `packages/shared`, `packages/db` or existing migrations after P0 is closed. Lanes add **new** migration files only, named `YYYYMMDDHHMM_<lane>_<what>.sql`, and the Lead merges them in order. Lanes code against it and never fork it.
3. **Money is sacred.**
   - Amounts are integer pesewas.
   - Ledger entries are double-entry.
   - Only server code mutates money state.
   - Every Paystack call has an idempotent reference.
   - Every webhook is signature-checked and deduplicated.
   - See [04](04-securepay-payments.md).
4. **No card images.** Never store a Ghana Card image or scan, and never log one. See [05](05-identity-verification.md).
5. **No invented copy.** Every user-facing string comes from [07-copy-deck.md](07-copy-deck.md) through the message catalogue `apps/web/messages/en-GH.json`. If a string is missing, the lane adds a placeholder key prefixed `TODO_COPY.` and flags it to the Lead. New copy is written with the `curate-with-taste` skill, following the voice rules in 07.
6. **Design Gate.** Screen-level UI work starts only after the design system is delivered (see §4). Before then, lanes build backend logic, server actions and data hooks, and use unstyled primitives where needed.
7. **A task is ticked only when it is tested end to end.** "Code written" is not done. See §6.
8. **Free tier first.** Do not add a paid service or raise a quota without the user's approval. Respect the cost guardrails in [02 §8](02-architecture.md).

---

## 2. Phase map

### 2.1 V1 phases

| Phase | File | Goal | Depends on | Can start before the Design Gate? |
|---|---|---|---|---|
| **P0** Foundation | [V1-P0-foundation.md](phases/V1-P0-foundation.md) | Monorepo, tooling, local Supabase, DB schema + RLS, shared domain package, CI, message catalogue, UI primitive slots | none | ✅ |
| **P1** Auth, onboarding, profiles | [V1-P1-auth-onboarding-profiles.md](phases/V1-P1-auth-onboarding-profiles.md) | Sign-up and sign-in, modes, client and freelancer onboarding, freelancer application, profiles | P0 | ✅ backend · ⏳ UI |
| **P2** Identity verification | [V1-P2-identity-verification.md](phases/V1-P2-identity-verification.md) | Ghana Card biometric check, credential badges, restricted categories | P0, P1 (users) | ✅ backend · ⏳ UI |
| **P3** Payments and SecurePay | [V1-P3-payments-securepay.md](phases/V1-P3-payments-securepay.md) | Paystack client, checkout, webhooks, ledger, release, clearance, payouts, refunds, receipts | P0 | ✅ backend · ⏳ UI |
| **P4** Marketplace | [V1-P4-marketplace.md](phases/V1-P4-marketplace.md) | Services, jobs, proposals, discovery and search, concierge | P1, P3 (checkout hook) | ⏳ mostly UI |
| **P5** Contracts, Workroom, messaging | [V1-P5-contracts-workroom-messaging.md](phases/V1-P5-contracts-workroom-messaging.md) | Offers, contracts, milestones, retainers, deliveries, Workroom, chat, notifications | P3, P4 | ✅ engine and messaging backend · ⏳ UI |
| **P6** Trust, reviews, disputes | [V1-P6-trust-reviews-disputes.md](phases/V1-P6-trust-reviews-disputes.md) | Reviews, cancellations and refunds, disputes, off-platform detection, reports and blocks, suspensions | P5 | ✅ backend · ⏳ UI |
| **P7** Admin console | [V1-P7-admin-console.md](phases/V1-P7-admin-console.md) | Ops console: queues, payments ops, concierge, config, audit log | P0 (shell), then each domain | ✅ (the admin UI can use the primitive kit) |
| **P8** Hardening and launch | [V1-P8-hardening-launch.md](phases/V1-P8-hardening-launch.md) | Dashboards, legal pages, performance, accessibility, security audit, full E2E regression, seed data, pilot launch | P1 to P7 | n/a |

### 2.2 Future work (not V1)

| Version | File | Opens when |
|---|---|---|
| **V1.5** Fast follow | [future/V1.5-fast-follow.md](future/V1.5-fast-follow.md) | V1 is closed (§9) and the user approves |
| **V2** Growth | [future/V2-growth.md](future/V2-growth.md) | Liquidity is proven and the user approves |
| **V3+** Later | [future/V3-later.md](future/V3-later.md) | Strategy calls for it |

### 2.3 Dependency graph

```mermaid
graph LR
  P0[P0 Foundation] --> P1[P1 Auth and Profiles]
  P0 --> P3[P3 Payments and SecurePay]
  P0 --> P7a[P7a Admin shell and config]
  P1 --> P2[P2 Identity verification]
  P1 --> P4[P4 Marketplace]
  P3 --> P4
  P3 --> P5[P5 Contracts, Workroom, Messaging]
  P4 --> P5
  P5 --> P6[P6 Trust, Reviews, Disputes]
  P2 --> P7b[P7b Admin queues]
  P5 --> P7b
  P6 --> P7b
  P7a --> P7b
  P1 & P2 & P4 & P5 & P6 & P7b --> P8[P8 Hardening and Launch]
  DG{{Design Gate}} -.UI tasks.-> P1 & P2 & P3 & P4 & P5 & P6
```

---

## 3. Parallel execution plan (waves and lanes)

The Lead runs the build in **waves**. Inside a wave, **lanes** run in parallel. Each lane is one subagent or one session, in its **own git worktree and branch**, and owns a fixed set of directories. Two lanes never own the same files.

### 3.1 How the Lead launches lanes

Use whichever mechanism the environment provides, in this order of preference:

1. **Subagents in worktrees.** Use the `Agent` tool with `isolation: "worktree"` and the lane brief from [09-agent-playbook.md §2](09-agent-playbook.md). Best for lanes that take under a few hours, where the Lead needs the result back to continue.
2. **Separate sessions.** Use the desktop app's start-session or hand-off, with `use_worktree: true`. Best for long lanes the user may want to watch or steer, such as P3 Payments or P5 Contracts.
3. **Workflow / swarm.** Use the `Workflow` tool only if the user has opted into multi-agent orchestration (for example by saying "ultracode" or "use a workflow"). It suits the P8 audit fan-out (performance, accessibility, security, copy) and the review-and-verify loops.

**Concurrency cap:** at most **5 writer lanes at once**. Read-only reviewers and auditors do not count towards the cap.

### 3.2 Waves

| Wave | Lanes (run in parallel) | Owner directories | Starts when | Ends when |
|---|---|---|---|---|
| **W0** | **Lead alone** (optionally one helper for CI) | entire repo | now | P0 exit criteria met and the **contracts are frozen** (`packages/shared` + `packages/db` tagged `shared@1.0`) |
| **W1** (pre-design) | **L-AUTH:** P1 backend (auth, users, modes, application state machine) | `packages/server/src/{auth,users}/**`, `apps/web/src/server/{auth,users}/**`, `apps/web/src/app/api/hooks/send-sms/**` | W0 done | P1 backend tasks ticked |
| | **L-KYC:** P2 backend (provider adapter, webhook, verification records) | `packages/server/src/kyc/**`, `apps/web/src/server/kyc/**`, `apps/web/src/app/api/webhooks/smileid/**` | W0 done | P2 backend tasks ticked |
| | **L-PAY:** P3 backend (Paystack client, webhooks, ledger, release, clearance, payouts, refunds, receipts, jobs) | `packages/server/src/{ledger,securepay,payouts,paystack,scheduler,receipts}/**`, `apps/web/src/server/payments/**`, `apps/web/src/app/api/{webhooks/paystack,paystack,cron}/**`, `apps/web/src/app/(app)/{wallet,receipts}/**`, `apps/web/src/app/pay/**` (UI tasks after the Design Gate) | W0 done | P3 backend tasks ticked |
| | **L-MSG:** P5 messaging and notifications backend (chat model, notification service, email and SMS adapters) | `packages/server/src/{messaging,notify}/**`, `apps/web/src/server/{messaging,notify}/**` | W0 done | messaging and notify tasks ticked |
| | **L-ADM-A:** P7a admin shell, auth guard, config editor, taxonomy editor, audit log | `apps/web/src/app/(admin)/**`, `packages/server/src/admin/**`, `apps/web/src/server/admin/**` | W0 done | P7a tasks ticked |
| **Design Gate** | Direction **E** is approved (2026-11-01) and specified in [06](06-design-system.md). The gate opens when V1-P0-T04 and V1-P0-T24 meet 06 §12 and the user signs off. | | | |
| **W2** (UI and marketplace) | **L-ONB:** P1 and P2 UI (sign-up, onboarding, profile editor, public profile, verification screens) | `apps/web/src/app/(auth)/**`, `apps/web/src/app/(app)/onboarding/**`, `apps/web/src/app/(app)/profile/**`, `apps/web/src/app/(public)/f/**` | Design Gate + W1 L-AUTH and L-KYC done | P1 and P2 UI tasks ticked |
| | **L-SRV:** P4 services and checkout UI | `apps/web/src/app/(app)/services/**`, `apps/web/src/app/(public)/s/**`, `packages/server/src/services/**`, `apps/web/src/server/services/**` | Design Gate + L-PAY done | P4 services tasks ticked |
| | **L-JOB:** P4 jobs and proposals | `apps/web/src/app/(app)/jobs/**`, `apps/web/src/app/(public)/j/**`, `packages/server/src/{jobs,proposals}/**`, `apps/web/src/server/{jobs,proposals}/**` | Design Gate + L-AUTH done | P4 jobs tasks ticked |
| | **L-DIS:** P4 discovery, search and concierge | `apps/web/src/app/(public)/{browse,search,how-ranking-works,concierge}/**`, the landing page `apps/web/src/app/(public)/page.tsx`, `packages/server/src/{search,concierge}/**`, `apps/web/src/server/{search,concierge}/**` | Design Gate | P4 discovery tasks ticked |
| **W3** (integration) | **L-CON:** P5 contracts engine, Workroom UI and chat UI | `packages/server/src/contracts/**`, `apps/web/src/server/contracts/**`, `apps/web/src/app/(app)/{workroom,messages,notifications}/**` | W2 L-SRV and L-JOB done | P5 tasks ticked |
| | **L-TRUST:** P6 reviews, cancellations, disputes and trust and safety | `packages/server/src/{reviews,disputes,safety}/**`, `apps/web/src/server/{reviews,disputes,safety}/**`, related UI routes | L-CON engine tasks ticked (UI can trail) | P6 tasks ticked |
| | **L-ADM-B:** P7b admin queues (applications, verification, moderation, disputes, payments ops, concierge) | `apps/web/src/app/(admin)/**` (shared with L-ADM-A, which has finished by now) | L-ADM-A done | P7b tasks ticked |
| **W4** (hardening) | **Lead + auditors:** P8 dashboards, legal pages, and audits for performance, accessibility, security rules and copy | various; the Lead assigns them | W3 done | **V1 closed** |

### 3.3 Merge protocol (Lead only)

1. Each lane works on its own branch, `v1/<lane>`, for example `v1/l-pay`.
2. When a lane reports done, the Lead does the following, in this order:
   1. Rebases the lane branch on `main`.
   2. Runs `pnpm verify`: typecheck, lint, unit tests, RLS tests and build.
   3. Runs the lane's E2E specs against local Supabase.
   4. Merges with `--no-ff`.
   5. Runs the full E2E smoke.
3. When several lanes finish together, merge them in dependency order: L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A. That covers W1; W2 and W3 follow the same rule.
4. If a lane needs a `packages/shared` or `packages/db` change, it sends a short **change request** to the Lead: what, why and which lanes are affected. The Lead applies it on `main`, tags `shared@1.x`, and tells the affected lanes to rebase.
5. After every merge, the Lead updates the status board (§7) and appends a line to the progress log (§8).

### 3.5 Cross-lane interface registry (authoritative)

This list is the binding contract between lanes. Where a phase file shows a slightly different signature, **this table wins**, and the Lead corrects the phase file. All functions live in `packages/server/src/<domain>/index.ts`. Functions that change money or state take a Drizzle transaction `tx` as their first argument.

| Owner lane | Function | Called by |
|---|---|---|
| L-PAY (P3) | `startFunding(userId, milestoneId)` → `{ accessCode, reference, breakdown }` | P4 checkout, P5 Workroom |
| L-PAY | `releaseMilestone(tx, milestoneId, actor: 'client' \| 'auto' \| 'admin')` | P5 approve and the auto_approve handler, P6 dispute |
| L-PAY | `refundMilestone(tx, milestoneId, amountPesewas \| 'remaining', reason)` | P5 requirements deadline, P6 refund requests and disputes |
| L-PAY | `applyDisputeSplit(tx, milestoneId, { toFreelancerPesewas, toClientPesewas, decidedBy, disputeId })` | P6 |
| L-PAY | `createPayouts(userId, trigger)`, `retryPayout(payoutId, adminId)`, `releaseHeldPayout(payoutId, adminId)` | P3 internal, wallet UI, P7 |
| L-PAY | `holdUserPayouts(tx, userId, reason)`, `releaseUserPayouts(tx, userId, adminId)` | P6 suspension, P7 |
| L-PAY | `getPaymentsHealth()`, `getMilestoneMoney(milestoneId)` | P7, P5 |
| L-PAY | Scheduler: `enqueueTask(tx, type, refId, runAt, seq?)`, `cancelTasks(tx, type, refId)`, `registerTaskHandler(type, fn)` | every lane |
| L-CON (P5) | `createServiceOrder(clientId, serviceId, tierKey)` (idempotent while unfunded), `submitRequirements`, `createOfferFromProposal`, `sendOffer`, `acceptOffer`, `submitDelivery`, `approveDelivery`, `requestRevision`, `endContract`, `pauseRetainer`, `resumeRetainer`, `cancelRetainer` | P4, UI |
| L-CON | Registers handlers for `auto_approve`, `remind_approval`, `open_cycle`, `remind_funding`, `expire_offer`, `requirements_deadline` | sweeper |
| L-MSG (P5) | `getOrCreatePairConversation(a, b, context)`, `sendMessage(senderId, conversationId, body, attachments)`, `postSystemMessage(tx, conversationId, type, params)`, `maskContactInfo(text, { hasContract })`, `isBlockedBetween(a, b)` | P4, P5, P6 |
| L-MSG | `notify(tx, userId, type, params, { email?, sms? })` | every lane |
| L-JOB (P4) | `markProposalHired(tx, proposalId)`, `markJobFilled(tx, jobId)` | P5 |
| L-TRUST (P6) | `openReviewWindow(tx, contractId)`. The Lead creates a no-op stub at the start of W3 so P5 can call it before P6 merges. | P5 |
| L-AUTH (P1) | `requireStepUp(userId, purpose)`, `decideApplication(...)` | P3 payout methods, P7 |
| L-KYC (P2) | `resolveManualReview(...)`, `reviewCredential(...)`, `hasBadge(userId, badge)` | P7, P4 restricted categories |

### 3.4 What the Lead does while lanes run

- Answers lane questions and resolves conflicts between lanes. The Lead never edits a lane's owned files while that lane is running.
- Reviews each lane's diff when it is handed back. For large diffs, the Lead gets an independent review using the `review-code-changes` skill, or `/code-review` if the user prefers.
- Keeps the decisions log, the status board and the progress log current.
- Prepares the next wave's briefs.

---

## 4. Gates

| Gate | Opens when | Who signs off | Unblocks |
|---|---|---|---|
| **Contracts Freeze** | P0 is done: `packages/db` (Drizzle schema + migrations + RLS) and `packages/shared` (types, Zod schemas, enums, state machines, money and fee helpers) implement everything in [03](03-data-model.md), with unit and RLS tests passing | Lead | W1 |
| **Design Gate** | The design direction is approved (**done 2026-11-01: direction E, see [06](06-design-system.md)**). V1-P0-T04 (tokens and component kit) and V1-P0-T24 (signature components, app shell, `/dev/ui` and the rebuilt E screens) are merged, and every item in 06 §12 is ticked | **User** | W2 UI tasks |
| **Payments Gate** | All of P3's E2E specs pass in Paystack **test mode**, including the webhook replay, idempotency and reconciliation tests | Lead | P4 checkout, P5 money flows |
| **V1 Close** | All P0 to P8 tasks are ticked, journeys J1 to J8 pass on a real Android device, the security rules audit is clean and the launch checklist is complete | **User** | future/ phases |

---

## 5. Task format (used in every phase file)

```markdown
- [ ] **V1-P3-T07 · Release milestone to clearing** · lane: L-PAY · features: PAY-02, PAY-05
  - **Do:** what to build (short).
  - **Accept:** observable acceptance criteria (bullets).
  - **Test:** unit / rules / integration / E2E spec names that must pass.
  - **Refs:** links to snippets or sections.
```

Task IDs are stable and never reused. Use a `[~]` prefix in the status column while a task is in progress. Ticking `[x]` follows §6.

---

## 6. Definition of Done

### 6.1 Task DoD
- [ ] The code is merged to `main` through §3.3.
- [ ] The acceptance criteria in the task are demonstrably met.
- [ ] The listed tests exist and pass in CI: unit (Vitest), RLS (local Supabase), integration (local Supabase) and E2E (Playwright) where specified.
- [ ] There are no `TODO_COPY.` keys left in the code paths the task touches.
- [ ] There are no new `any` types, eslint suppressions, console logs of personal data, or secrets in the client bundle.
- [ ] Screens are checked at 360 px width and work with the Fast 3G throttle. This applies only after the Design Gate.

### 6.2 Phase DoD
- [ ] Every task in the phase is ticked.
- [ ] The phase's exit criteria (at the bottom of each phase file) are met.
- [ ] The journeys the phase touches pass in the E2E suite.
- [ ] The status board and progress log are updated.

---

## 7. Status board (the Lead keeps this current)

| Phase | Status | Lanes | Tasks done / total | Gate / blockers |
|---|---|---|---|---|
| P0 Foundation | 🟦 In progress | Lead + CI/UI helpers | 8 / 24 | Contracts Freeze open; [current evidence](../implementation/W0-continuation.md) |
| P1 Auth, onboarding, profiles | ⬜ Not started | L-AUTH, L-ONB | 0 / 18 | Design Gate (UI) |
| P2 Identity verification | ⬜ Not started | L-KYC, L-ONB | 0 / 15 | Provider sandbox keys |
| P3 Payments and SecurePay | ⬜ Not started | L-PAY | 0 / 31 | Paystack test keys |
| P4 Marketplace | ⬜ Not started | L-SRV, L-JOB, L-DIS | 0 / 28 | Design Gate, Payments Gate |
| P5 Contracts, Workroom, messaging | ⬜ Not started | L-MSG, L-CON | 0 / 30 | Payments Gate |
| P6 Trust, reviews, disputes | ⬜ Not started | L-TRUST | 0 / 24 | P5 engine |
| P7 Admin console | ⬜ Not started | L-ADM-A, L-ADM-B | 0 / 18 | none |
| P8 Hardening and launch | ⬜ Not started | Lead + auditors | 0 / 20 | P1 to P7 |
| **V1** | ⬜ Open | | 0 / 208 | V1 Close gate |

Status values: ⬜ Not started · 🟦 In progress · 🟨 In review / merging · ✅ Done · ⛔ Blocked.

---

## 8. Progress log (append only)

| Date | Who | Entry |
|---|---|---|
| 2026-11-01 | Planning session | PRD set created: 207 V1 tasks across P0 to P8. Stack: Vercel + Supabase, Paystack (test mode), Smile ID (sandbox). Next: design direction, which produces `06-design-system.md` and opens the Design Gate. W0 (P0) and W1 backend lanes may start before design. |
| 2026-11-01 | Planning session | Design direction **E** approved: Chat Desk with matte Ghana bands (charcoal for accounting, red for marketing, gold for admin; green only for money and approvals) and stamps for money states. Written up as [06-design-system.md](06-design-system.md), with mockups in `docs/design/mockups/`. Added V1-P0-T24, which opens the Design Gate. |
| 2026-11-01 | Lead | Started W0: workspace/app, shared money/enums/state, initial 49-table schema/RLS, local Supabase, copy catalogue and CI smoke. Independent review fixes applied. Private `rofyray/gig-wura` repository created at the user’s request. [W0 evidence and remaining work](../implementation/W0-checkpoint.md), [W1 dispatch briefs](../implementation/W1-launch.md), [weekly cost checklist](../ops/cost-checklist.md). W1 remains gated; no contracts-freeze tag. |
| 2026-11-01 | Lead | Foundation commit `f95748d` pushed to private `rofyray/gig-wura`. Hosted Verify and E2E passed; local checks: 608 unit, 12 RLS, 9 DB and 27 browser smoke checks. W0 still open; complete remaining acceptance work before W1 dispatch. |

| 2026-11-02 | Lead | Integrated queue/outbox, session/action plumbing, Storage policies, shared input schemas, full taxonomy/templates/local personas, local admin/auth fixtures and direction-E development screens. Targeted review corrected queue pool exhaustion, dispute SMS params, media limits and service JSON/derived-price gaps. [Continuation evidence and remaining freeze work](../implementation/W0-continuation.md). W1 remains gated; no shared@1.0 tag or Design Gate signoff. |

| 2026-11-02 | Lead | Hosted [Verify](https://github.com/rofyray/gig-wura/actions/runs/41415286154) and [E2E](https://github.com/rofyray/gig-wura/actions/runs/41415286116) passed on `ac18a2f`. Closed T01/T03/T05/T06/T14/T15/T21/T22 against their acceptance evidence; P0 is 8/24, freeze still open. Created Hobby Vercel project `gigwura` via CLI fallback; Git linking needs repository access and Supabase organization selection remains pending. |

| 2026-11-02 | Lead | Packaging fix `49a30af` passed hosted [Verify](https://github.com/rofyray/gig-wura/actions/runs/41416024540) and [E2E](https://github.com/rofyray/gig-wura/actions/runs/41416024620). Protected [foundation preview](https://gigwura-ftquplfzm-lynxsphynxco.vercel.app) ready: root 200, dev UI 404, health honestly unconfigured pending Supabase. Local gallery running for design review. GitHub app configuration is awaiting the user’s passkey re-authentication; no extra repository permissions changed. |

---

## 9. Closing V1

When every row in §7 is ✅, the Lead does the following:

1. Runs the full regression ([08 §6](08-testing-qa.md)) on a real Android device and on desktop.
2. Completes the launch checklist in [V1-P8](phases/V1-P8-hardening-launch.md).
3. Writes a **V1 close-out note** at the end of §8: what shipped, known issues and deferred items. Moves any deferred V1 items into [future/V1.5-fast-follow.md](future/V1.5-fast-follow.md) with their original IDs.
4. Asks the user to sign off on the **V1 Close** gate.
5. Only after sign-off, opens V1.5 scoping from [future/](future/).

---

## 10. Inputs the Lead needs from the user (ask once, early)

| Needed by | Item | Notes |
|---|---|---|
| W0 | GitHub repo, Vercel account (Hobby) and Supabase account (Free), or permission to create them | See [02 §1](02-architecture.md) |
| W1 L-PAY | Paystack **test** secret and public keys (Ghana business account) | Live keys only after the business is registered |
| W1 L-KYC | Smile ID portal account with **sandbox** keys and **Ghana enabled** (see [05 §1](05-identity-verification.md)) | Until then the lane builds against the `mock` driver |
| W1 L-MSG | Resend account (and sender domain if available); Arkesel account with sender ID "GigWura" registered | `console` drivers until then |
| Design Gate | Sign-off on the built `/dev/ui` screens (V1-P0-T24) | Direction E is already approved |
| P8 | Legal entity details for the Terms and Privacy pages; WhatsApp support number | |

| 2026-11-02 | Lead | Approved Free Supabase staging and its dedicated runtime login are provisioned. GitHub is linked to Vercel; [PR #1](https://github.com/rofyray/gig-wura/pull/1) produces automatic protected previews. Health and manual worker calls return 200, unauthenticated worker calls 401, and immediate repeated work is idempotent. Local verification: 699 unit, 41 RLS, 25 DB tests; nine hosted browser smoke cases passed. London remains provisional, recurring cron is not yet enabled, and Production has no staging credentials. [Staging evidence](../implementation/W0-staging.md). T18 is in progress; W0 acceptance remains 8/24 and W1 is still gated. |
