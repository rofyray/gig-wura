# V1-P3 · Payments and SecurePay

> **Version:** V1 (MVP / prototype) · **Status:** ⬜ Not started · **Lane:** L-PAY
> Driver: [00-DRIVER.md](../00-DRIVER.md) · Spec: [04-securepay-payments.md](../04-securepay-payments.md) · Data: [03-data-model.md](../03-data-model.md) · Stack: [02-architecture.md](../02-architecture.md)

---

## 1. Goal

Build the complete money engine. That means collecting a milestone or cycle payment through Paystack, holding it in the ledger (shown to users as "SecurePay"), releasing it, letting it clear, paying it out to MoMo or a bank account, refunding it, issuing receipts, and reconciling every day. All of this runs in Paystack **test mode**. Every money path must be idempotent, double-entry balanced, and covered by tests before the **Payments Gate** opens.

### 1.1 Features in scope
PAY-01, PAY-02, PAY-03, PAY-04, PAY-05 (fixed clearance), PAY-06, PAY-07, PAY-08, PAY-09, PAY-10.

### 1.2 Out of scope (do not build)
- Saved cards / AutoFund for retainers (PAY-12, V1.5)
- Tiered clearance (PAY-05 tiered, V1.5)
- Split-fee option (PAY-14, V2)
- USD or diaspora flows (PAY-15/17)
- Second payment rail (PAY-16)
- Direct Charge API MoMo UI (V1 uses the Paystack popup only)
- WHT calculation (D-003)

### 1.3 Ownership boundary with P5 (read this before coding)
- **P3 owns the money functions.** These cover the ledger, payments, payouts, refunds, receipts, and every Paystack call.
- **P5 owns contract orchestration.** That means contract and milestone creation, deliveries, approvals as user actions, the Workroom UI, and dispute flows (the dispute flows sit in P6).
- **How the two connect:**
  - P5 and P6 call the P3 functions listed in §4 **inside their own database transaction**.
  - P3 never decides *when* a milestone is approved. It only moves money once it is told to.
  - P3 does own the money-side state columns on `milestones`: `funding_pending → funded`, `→ released`, `→ refunded`/`partially_refunded`.

---

## 2. Dependencies and gates

| Item | Needed for |
|---|---|
| **Contracts Freeze** (P0): `packages/db` schema with the money tables, enums and the `scheduled_tasks` sweeper skeleton | All backend tasks |
| Paystack **test** keys (00 §10) | T03 onward against the real sandbox. Use the mock server (T02) until the keys arrive. |
| **Design Gate** | UI tasks marked ⏳ |
| P5 `contracts` service (`createServiceOrder`, offer acceptance) | Only for the E2E journeys. Backend tasks use fixtures that insert contracts and milestones directly. |
| **Exit = Payments Gate** (00 §4) | Unblocks P4 checkout and the P5 money flows |

### 2.1 Owned directories (00 §3.2)
- `packages/server/src/{ledger,securepay,payouts,paystack,scheduler}/**`
- `apps/web/src/server/payments/**`
- `apps/web/src/app/api/{webhooks/paystack,paystack,cron}/**`
- **UI (W2):**
  - `apps/web/src/components/securepay/**`
  - `apps/web/src/app/(app)/wallet/**` (see note)
  - `apps/web/src/app/(app)/receipts/**`
  - `apps/web/src/app/pay/return/**`
- **Shared:** `scripts/webhook-simulator.ts`, `scripts/reconcile-dry-run.ts`, `e2e/mocks/paystack.ts`

> The wallet UI (`(app)/wallet/**`), receipts and `/pay/return` belong to L-PAY. This is confirmed in 00 §3.2.

### 2.2 Parallel groups inside L-PAY
L-PAY is one writer lane, but its work splits into groups that can run as separate sub-tasks. The Lead may split it into two worktrees: **A+B** and **C+D**.

| Group | Tasks | Can start |
|---|---|---|
| **A. Foundations** | T01–T05 | W1 day 1 |
| **B. Collection** | T06–T11 | After T01–T04 |
| **C. Release, clearance, payouts** | T12–T19 | After T04 (ledger) |
| **D. Refunds, receipts, reconcile, tooling** | T20–T25 | After T04 |
| **E. UI** ⏳ Design Gate | T26–T30 | Design Gate + B/C done |
| **F. Gate** | T31 | All above |

---

## 3. Tasks

### Group A: Foundations

- [ ] **V1-P3-T01 · Paystack client wrapper** · lane: L-PAY · features: PAY-01, PAY-04
  - **Do:** Implement `packages/server/src/paystack/client.ts` exactly as in [04 §9](../04-securepay-payments.md#9-paystack-client-wrapper). Add `PAYSTACK_BASE_URL` (default `https://api.paystack.co`) so CI can point at the mock. Add typed `PaystackError` and add `isInconclusive(e)` (timeouts, 5xx, network errors).
  - **Accept:** All methods in 04 §9 exist and are typed. `currency: 'GHS'` is always sent on transfer and refund. The secret key never reaches the client bundle (`import 'server-only'`).
  - **Test:** `paystack/client.test.ts` (request shapes, header, error mapping, timeout → inconclusive) against the mock (T02).
  - **Refs:** [04 §9](../04-securepay-payments.md#9-paystack-client-wrapper).

- [ ] **V1-P3-T02 · Paystack mock server for CI** · lane: L-PAY · features: PAY-01, PAY-04, PAY-10
  - **Do:** Write `e2e/mocks/paystack.ts`, a small HTTP server (Node `http` or Hono) that implements every endpoint in 04 §9. Scenarios can be selected per reference via a header `x-mock-scenario` or an in-memory registry: `success`, `failed`, `abandoned`, `amount_mismatch`, `transfer_failed`, `transfer_reversed`, `refund_failed`, `refund_needs_attention`, `timeout`, `insufficient_balance`. It can also emit signed webhooks to a configured URL after a delay.
  - **Accept:** `pnpm mock:paystack` starts it on port 4010. Playwright global setup can start and stop it. Webhooks are signed with `PAYSTACK_SECRET_KEY` exactly as Paystack signs them (HMAC SHA512 hex of the raw body).
  - **Test:** `e2e/mocks/paystack.selftest.ts`.
  - **Refs:** [04 §10](../04-securepay-payments.md#10-test-mode-and-mocks).

- [ ] **V1-P3-T03 · Fee helpers and breakdowns** · lane: L-PAY · features: PAY-09
  - **Do:** Put `bpsOf`, `fundingBreakdown` and `releaseBreakdown` in `packages/shared/src/fees.ts`. This file belongs to the Lead after P0. If P0 shipped only stubs, send the Lead a change request with the implementation. Add `formatGHS` usage examples.
  - **Accept:** Integer-only maths. Half-up rounding. Inputs that are negative or non-integer throw. The example in 04 §3 (150 000 → processing 2 925, total 152 925, fee 15 000, net 135 000) passes.
  - **Test:** `fees.test.ts` with fast-check properties: `toFreelancer + platformFee === gross`; `totalCharged - processingFee === milestone`; results are always integers and ≥ 0.
  - **Refs:** [04 §3](../04-securepay-payments.md#3-fee-maths).

- [ ] **V1-P3-T04 · Ledger core** · lane: L-PAY · features: PAY-02, PAY-03
  - **Do:** Write a migration `…_l-pay_ledger.sql` (if P0 did not already create it) with:
    - the deferred constraint trigger `ledger_tx_balanced()`, which checks that Σ debit = Σ credit per transaction at commit;
    - the trigger `apply_posting()`, which updates `ledger_accounts.balance_pesewas`, adding for debit-normal accounts and the reverse for credit-normal ones;
    - a check that blocks negative balances on `hold:%`, `wallet:%`, `refunds:payable` and `suspense:%`;
    - the `wallets` view (security_invoker), plus its RLS policy for the owner.

    Then add `packages/server/src/ledger/`, containing:
    - `postLedger(tx, type, idempotencyKey, postings, refs)`. It inserts into `ledger_transactions` with `on conflict (idempotency_key) do nothing`, returns `{ applied: boolean }`, and creates account rows lazily (`insert … on conflict do nothing`);
    - posting builders for every entry in [04 §4.2](../04-securepay-payments.md#42-journal-entries): `fundPostings`, `releasePostings`, `clearPostings`, `payoutInitPostings`, `payoutSuccessPostings`, `payoutFailPostings`, `refundInitPostings`, `refundProcessedPostings`, `refundFailedPostings`;
    - `getWallet(userId)`.
  - **Accept:**
    - An unbalanced transaction fails at commit.
    - A duplicate idempotency key is a no-op.
    - A wallet can never go negative.
    - Balances equal the sum of postings.
  - **Test:**
    - `ledger.test.ts` (integration, local Supabase).
    - `ledger.property.test.ts` (fast-check: random sequences of fund, release, clear, payout_init, payout_success, payout_fail, refund_init, refund_processed and refund_failed). The invariants in 04 §4.3 (1–4) must hold, plus `cash:paystack = Σ liabilities + Σ revenue − Σ expenses`.
    - RLS: `supabase/tests/rls/ledger.test.ts` (no client access; owner reads only its own wallet view).
  - **Refs:** [04 §4](../04-securepay-payments.md#4-ledger), [03 §2.6](../03-data-model.md#26-money-details-in-04).

- [ ] **V1-P3-T05 · Scheduler and sweeper route** · lane: L-PAY · features: PAY-02
  - **Do:** Build `packages/server/src/scheduler/`:
    - `enqueueTask(tx, type, refTable, refId, runAt, seq?)` with `dedupe_key = {type}:{refId}:{seq}` and `on conflict do nothing`;
    - `cancelTasks(tx, type, refId)`;
    - a handler registry `registerTaskHandler(type, fn)`;
    - `runDueTasks({ limit: 50, budgetMs: 8000 })`, using `for update skip locked`, a retry with backoff (attempts ≤ 5), then `failed` plus an admin alert.

    Add the route `apps/web/src/app/api/cron/sweeper/route.ts`, which checks `Authorization: Bearer ${CRON_SECRET}`. Add the migration that schedules `pg_cron` every 5 minutes with `net.http_post` to the sweeper and daily at 02:00 to `/api/cron/reconcile`. Add `.github/workflows/cron-fallback.yml` (every 10 min, off by default; a repository variable enables it) and `keepalive.yml` (daily). Other lanes register their own handlers. This task ships only the payments handlers (T09, T13, T16, T18).
  - **Accept:**
    - Two concurrent sweeper calls never process the same task.
    - A handler throwing marks the task for retry.
    - A run stays under the time budget.
    - A request without the bearer gets 401.
    - P0's confirmation of `pg_cron` on Free is recorded as D-018. The fallback works if `pg_cron` is unavailable.
  - **Test:** `scheduler.test.ts` (concurrency with two parallel `runDueTasks`, idempotent enqueue, backoff); `cron-route.test.ts`.
  - **Refs:** [02 §3 principle 4](../02-architecture.md#3-system-overview), [04 §8](../04-securepay-payments.md#8-scheduled-tasks-owned-by-payments).

### Group B: Collection (funding)

- [ ] **V1-P3-T06 · startFunding service and server action** · lane: L-PAY · features: PAY-01, PAY-02, PAY-09
  - **Do:** Implement `startFunding(tx, userId, milestoneId)` as in [04 §5.1](../04-securepay-payments.md#51-initialize-server). Expose it as the `fundMilestoneAction` server action in `apps/web/src/server/payments/`. Phone-only users get the synthetic email `{uid}@pay.gigwura.app` and `metadata.phone`. Paystack initialize happens after the row lock but before commit. If initialize throws, the transaction rolls back and the error maps to `errors.payment.providerDown`.
  - **Accept:**
    - Only the contract's client can fund.
    - Only an `awaiting_funding` milestone is fundable.
    - Each attempt gets a reference `gw-ms-{milestoneId}-{attempt}`.
    - `verify_payment` is enqueued at +5 min.
    - The response includes `{ accessCode, reference, breakdown }`.
    - Paystack being down leaves no `payments` row behind (edge case 13).
  - **Test:** `startFunding.test.ts` (auth, state guard, attempt numbering, rollback on provider error).
  - **Refs:** [04 §5.1](../04-securepay-payments.md#51-initialize-server), [03 §3.7](../03-data-model.md#37-milestone-or-cycle-milestone_state).

- [ ] **V1-P3-T07 · Paystack webhook route** · lane: L-PAY · features: PAY-01, PAY-02
  - **Do:** Build `apps/web/src/app/api/webhooks/paystack/route.ts` as in [04 §5.3](../04-securepay-payments.md#53-webhook-route):
    - HMAC SHA512 over the raw body, compared timing-safe;
    - an optional IP allowlist behind `PAYSTACK_ENFORCE_IP`;
    - deduplication through `webhook_events.dedupe_key`;
    - a dispatcher to handlers by event type ([04 §5.5](../04-securepay-payments.md#55-events-handled));
    - on failure, return 500 and set the row to `status='failed'` so that a retry re-processes it instead of skipping it;
    - an invalid signature returns 401 and writes a `safety_events` row.
  - **Accept:** All events in 04 §5.5 route to a handler or are acknowledged with 200. Processing finishes in under 3 s on local Supabase.
  - **Test:** `webhook-paystack.test.ts` (valid, invalid signature, duplicate, failed-then-retry reprocesses, unknown event → 200).
  - **Refs:** [04 §5.3, §5.5](../04-securepay-payments.md#53-webhook-route).

- [ ] **V1-P3-T08 · applyChargeSuccess (idempotent)** · lane: L-PAY · features: PAY-02, PAY-03, PAY-08
  - **Do:** Implement [04 §5.4](../04-securepay-payments.md#54-applychargesuccess-idempotent-called-by-the-webhook-and-by-the-verify_payment-task):
    - it always re-verifies with `GET /transaction/verify`;
    - it locks the payment, then the milestone;
    - on success it posts the **fund** entry, sets the milestone to `funded`, bumps `contracts.funded_pesewas`, writes `contract_activity`, issues a receipt (T22) and adds notifications to the outbox (the outbox writer is called through the `notify()` interface from L-MSG; use the stub from P0 until L-MSG merges).

    Handle every edge case in [04 §11](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3), items 1 to 6:
    - amount or currency mismatch: flag it and alert an admin;
    - the milestone is no longer `funding_pending`: `autoRefundOrphan`;
    - the client paid twice: the second payment is auto-refunded;
    - money arrives with no matching payment row: post to the `suspense:unmatched` account.
  - **Accept:** Calling it N times has the same effect as calling it once. Each edge case leads to the documented end state. The client sees the milestone change to `funded` through Realtime.
  - **Test:** `applyChargeSuccess.test.ts` covers one test per edge case 1–6 plus a happy path. The ledger property harness from T04 is reused.
  - **Refs:** [04 §5.4](../04-securepay-payments.md#54-applychargesuccess-idempotent-called-by-the-webhook-and-by-the-verify_payment-task), [04 §11](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3).

- [ ] **V1-P3-T09 · verify_payment task** · lane: L-PAY · features: PAY-07
  - **Do:** Write a handler that calls `applyChargeSuccess(reference)`. If Paystack reports `abandoned` or `failed`, set the payment to that status and move the milestone `funding_pending → awaiting_funding` (when it is still on this payment). If the result is `ongoing`/`pending`, reschedule at +15 min and then +60 min. After that, mark the payment `abandoned`.
  - **Accept:** A popup that is closed without paying returns the milestone to fundable within 5 minutes of the next sweep. A late success (after +5 min) still funds the milestone.
  - **Test:** `verifyPayment.test.ts` (abandoned, late success, ongoing then success).
  - **Refs:** [04 §8](../04-securepay-payments.md#8-scheduled-tasks-owned-by-payments).

- [ ] **V1-P3-T10 · Payment status endpoint** · lane: L-PAY · features: PAY-07
  - **Do:** Add `GET /api/securepay/status/[reference]`, readable only by the payer. It returns `{ paymentStatus, milestoneState }`. It also triggers a verify if the payment has been `initialized`/`pending` for more than 60 s and none ran in the last 30 s. This is a fallback for clients without Realtime.
  - **Accept:** Users who are not the payer get 404. Polling cannot make more than 1 Paystack verify call per 30 s per reference.
  - **Test:** `status-route.test.ts`.
  - **Refs:** [04 §5.2](../04-securepay-payments.md#52-client-browser).

- [ ] **V1-P3-T11 · Client checkout hook (headless)** · lane: L-PAY · features: PAY-01, PAY-07
  - **Do:** Write `apps/web/src/components/securepay/usePaystackCheckout.ts`. It dynamically imports `@paystack/inline-js` (2.28.x) only when needed and uses the `paystack-inline.d.ts` types from 04 §5.2. It exposes the state machine `idle → initializing → in_popup → confirming → funded | failed | cancelled | still_confirming` (after 3 min). It subscribes through Realtime to the milestone row, with the T10 polling as a fallback. Ship it headless (logic only). UI comes in T27.
  - **Accept:**
    - The hook resolves `funded` even when the webhook arrives before `onSuccess`.
    - `still_confirming` appears after 3 min.
    - Calling it again after `cancelled` starts a new attempt.
    - The inline-js script is absent from routes that never pay (bundle check).
  - **Test:** `usePaystackCheckout.test.tsx` (mocked PaystackPop and Realtime).
  - **Refs:** [04 §5.2](../04-securepay-payments.md#52-client-browser).

### Group C: Release, clearance and payouts

- [ ] **V1-P3-T12 · Money interface for P5/P6: release, refund, split** · lane: L-PAY · features: PAY-02, PAY-10
  - **Do:** Publish these functions from `packages/server/src/securepay/index.ts`. Each takes the caller's transaction (`tx`) and must be called inside the caller's own transaction after the caller has locked the milestone:
    ```ts
    releaseMilestone(tx, milestoneId: string, actor: { kind: 'client' | 'auto' | 'admin'; userId?: string }):
      Promise<{ toFreelancerPesewas: number; platformFeePesewas: number; clearingItemId: string }>
    refundMilestone(tx, milestoneId: string, amountPesewas: number | 'remaining',
      reason: { code: string; note?: string; requestedBy: string; refundProcessingFee?: boolean }):
      Promise<{ refundId: string; amountPesewas: number }>   // posts refund_init; Paystack call happens after commit (T20)
    applyDisputeSplit(tx, milestoneId: string, split: { toFreelancerPesewas: number; toClientPesewas: number; decidedBy: string; disputeId: string }):
      Promise<{ release?: ReleaseResult; refund?: RefundResult }>  // validates sum === remaining hold
    getMilestoneMoney(tx, milestoneId): Promise<{ heldPesewas: number; refundedPesewas: number; releasedPesewas: number }>
    ```
    - `releaseMilestone` posts **release** using the contract's `platform_fee_bps` snapshot. It sets `approved_at/by`, `released_at`, `released_to_freelancer_pesewas` and `platform_fee_pesewas`, and sets state `released`. It inserts a `clearing_items` row and enqueues `clear_funds` at +`clearance_days`. It bumps `contracts.released_pesewas` and cancels the `auto_approve`/`remind_approval` tasks.
    - It does **not** open the next milestone. P5 does that.
    - `refundMilestone` handles both full and partial refunds and sets the state to `refunded` or `partially_refunded`.
    - All three functions write `contract_activity`.
  - **Accept:** The signatures are frozen and exported, with JSDoc. Every guard throws a typed `DomainError`. After a split, the hold balance is 0 and fee maths applies only to the released part.
  - **Test:** `securepay-interface.test.ts` (release math, partial refund, 60/40 split as in 04 §4.2, guards for wrong state, sum mismatch, double release).
  - **Refs:** [04 §4.2](../04-securepay-payments.md#42-journal-entries), [03 §3.7](../03-data-model.md#37-milestone-or-cycle-milestone_state).

- [ ] **V1-P3-T13 · Release API supports the auto and admin actors** · lane: L-PAY · features: PAY-02
  - **Do:** Make sure `releaseMilestone(tx, milestoneId, actor)` accepts `client`, `auto` and `admin` actors and records `approved_by`. **The `auto_approve` and `remind_approval` task handlers are registered by L-CON in P5** (V1-P5-T19 and V1-P5-T21), and they call this function. P3 does not register them. P5 also opens the next milestone or completes the contract after a release, so there is no `onMilestoneReleased` hook.
  - **Accept:** A release with actor `auto` on a milestone that is no longer `submitted` throws `ILLEGAL_TRANSITION` and changes nothing. `approved_by` is stored correctly.
  - **Test:** `securepay-interface.test.ts` (actor cases).
  - **Refs:** [00 §3.5 interface registry](../00-DRIVER.md#35-cross-lane-interface-registry-authoritative).

- [ ] **V1-P3-T14 · Clearance (clear_funds)** · lane: L-PAY · features: PAY-03, PAY-05
  - **Do:** Write a handler that posts **clear** (`clear:{clearingItemId}`), sets the item to `available` and sends a `funds_available` notification. If `flags.auto_payout_enabled` is on and the user has a default verified method, it calls `createPayouts(userId, 'auto')`.
  - **Accept:** Each clearing item clears exactly once. `wallets.available` increases by the item amount.
  - **Test:** `clearFunds.test.ts`.
  - **Refs:** [04 §4.2](../04-securepay-payments.md#42-journal-entries).

- [ ] **V1-P3-T15 · Payout methods backend** · lane: L-PAY · features: PAY-04, PAY-06
  - **Do:** Build `packages/server/src/payouts/methods.ts`:
    - `listProviders()`: `GET /bank?currency=GHS&type=mobile_money` plus `GET /bank?currency=GHS`, excluding "Bank of Ghana", cached for 24 h in memory or a cache table.
    - `previewAccountName({ type, bankCode, accountNumber })`: try resolve first. If resolve fails for MoMo, fall back to creating the recipient and reading `details.account_name`, and mark the result `source: 'recipient'`.
    - `addPayoutMethod(...)`: requires a step-up OTP verified within the last 10 minutes (Supabase `reauthenticate`, or a phone OTP challenge via P1's auth helpers); computes `account_number_hash` = HMAC(HASH_PEPPER); stores the masked number and `recipient_code`; on a duplicate hash for another user, sets `held_for_review` and writes a `duplicate_payout_method` safety event; compares the name with the KYC `verified_name` (05 §3.2), and on a mismatch keeps the method saved but holds payouts for admin review.
    - `setDefault` and `removeMethod` (soft delete; blocked while a payout is processing).

    Notify the user's other channel whenever a method is added or changed.
  - **Accept:**
    - Recipient codes are uppercase (`MTN`/`VOD`/`ATL`).
    - The full account number is never stored.
    - An attempt without a fresh OTP is rejected with `errors.payout.stepUpRequired`.
    - Duplicates are held for review.
  - **Test:** `payoutMethods.test.ts` (resolve fallback, duplicate, name mismatch hold, step-up); RLS `payout_methods.test.ts` (owner read only, no client write).
  - **Refs:** [04 §6.1](../04-securepay-payments.md#61-payout-methods).

- [ ] **V1-P3-T16 · createPayouts (with MoMo cap splitting)** · lane: L-PAY · features: PAY-04, PAY-06
  - **Do:** `createPayouts(userId, trigger)` locks the user's available balance and does the following:
    - It splits the balance into payouts. Each MoMo payout is capped at `momo_single_payout_max_pesewas` and each bank payout at `transfer_max_pesewas`.
    - A final remainder below `transfer_min_pesewas` stays available.
    - Each payout is inserted as `queued` with reference `gw-po-{uuid}` (lowercase, 16–50 chars) and gets a `run_payout` task.
    - Manual withdrawal (`withdrawAction`) requires a step-up OTP. It is blocked while any payout for the user is `processing`.
  - **Accept:**
    - GH₵ 7,500 to MoMo with a GH₵ 3,000 cap produces 3,000 + 3,000 + 1,500.
    - Concurrent calls never create a double payout, because the user's available balance is row-locked.
    - The user is shown a hint to use a bank account for large sums (copy key `wallet.tip.bankForLarge`).
  - **Test:** `createPayouts.test.ts` (split math, remainder, concurrency, step-up).
  - **Refs:** [04 §6.2](../04-securepay-payments.md#62-run-a-payout-task-run_payout).

- [ ] **V1-P3-T17 · runPayout and transfer approval URL** · lane: L-PAY · features: PAY-04
  - **Do:**
    - Implement `runPayout` as in [04 §6.2](../04-securepay-payments.md#62-run-a-payout-task-run_payout). Hold the payout for KYC or account status, an unverified method, or an amount below the minimum. Check the balance with `GET /balance` against amount + fee (GH₵ 1 for MoMo, GH₵ 8 for bank). Post **payout_init**. Call `POST /transfer` outside the DB transaction.
    - **Manual Payouts and T+1 timing:** in live mode, collections reach the balance the next day. If the balance is short, defer hourly. After 48 h, alert an admin (edge case 7).
    - **Test transfers always succeed**, so failure paths are only exercised through the mock.
    - Build `apps/web/src/app/api/paystack/transfer-approval/route.ts` as in [04 §6.3](../04-securepay-payments.md#63-transfer-approval-url-defence-in-depth). Capture one real test-mode approval payload and record its shape in 04 §6.3 through a change request to the Lead.
  - **Accept:**
    - A payout in `processing` with a matching reference, amount and recipient is approved. Anything else is rejected.
    - An inconclusive transfer error reuses the **same reference** on retry.
    - Fees post to `expense:transfer_fees` on success.
  - **Test:** `runPayout.test.ts` (holds, insufficient balance defer, inconclusive → same-ref retry, confirmed failure → new attempt); `transfer-approval.test.ts`.
  - **Refs:** [04 §6.2, §6.3](../04-securepay-payments.md#62-run-a-payout-task-run_payout).

- [ ] **V1-P3-T18 · Transfer results, verify_payout and retries** · lane: L-PAY · features: PAY-04
  - **Do:**
    - `applyTransferResult(reference, status, reason?)`:
      - `success`: post **payout_success** with the fee, issue a payout receipt, notify `payout_sent` (with SMS).
      - `failed`/`reversed`: post **payout_fail**, so money returns to available, then notify `payout_failed`.
      - Automatic retries happen at +1 h, +6 h and +24 h, each with a **new attempt reference**. After 3 failures the payout stays failed and the user is asked to check their method.
      - `reversed` after `success` (edge case 8) also opens an admin review.
    - `verify_payout` handler: `GET /transfer/verify/:reference` at +30 min. Apply the result if it is conclusive, otherwise reschedule. After 24 h, alert an admin.
  - **Accept:** The webhook and the verify task both converge on one result. No result is ever applied twice.
  - **Test:** `transferResult.test.ts` (each status, retry schedule, reversed-after-success).
  - **Refs:** [04 §5.5, §6.2](../04-securepay-payments.md#55-events-handled).

- [ ] **V1-P3-T19 · Suspension and on_hold payouts** · lane: L-PAY · features: PAY-04
  - **Do:** Add a `holdUserPayouts(tx, userId, reason)` and `releaseUserPayouts(tx, userId, adminId)` API. P6/P7 call it when suspending or reinstating a user. Queued payouts move to `on_hold`. Available balances stay where they are and become withdrawable again once an admin releases the hold (journey J8).
  - **Accept:** A suspended user's payouts never reach Paystack. An admin release requeues them. Both actions write `audit_logs` via the caller.
  - **Test:** `payoutHolds.test.ts`.
  - **Refs:** [04 §11 item 10](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3).

### Group D: Refunds, receipts, reconcile and tooling

- [ ] **V1-P3-T20 · Refund execution and refund webhooks** · lane: L-PAY · features: PAY-10
  - **Do:**
    - `executeRefund(refundId)` runs after the caller commits. P5/P6 call it via `afterCommit`, or it is picked up by a `run_refund` task when the caller can't. It calls `POST /refund { transaction: payment.reference, amount, currency: 'GHS', merchant_note, customer_note }` and sets `refunds.status`.
    - Webhook handlers:
      - `refund.processed`: post **refund_processed**, bump `contracts.refunded_pesewas`, issue a refund receipt, notify the client.
      - `refund.failed`: post **refund_failed**, so the money is held again, and alert an admin.
      - `refund.pending`, `processing` and `needs-attention`: update the status. `needs-attention` also alerts an admin.
    - The processing fee is not refunded unless `refundProcessingFee` is set.
    - Copy tells the client a refund can take up to 10 working days.
  - **Accept:** Full and partial refunds both reconcile. A failed refund returns the money to the hold. The test cards from 04 §10 drive the outcomes in the sandbox.
  - **Test:** `refunds.test.ts` (each webhook status, partial ≥ GH₵ 10, cannot exceed the hold).
  - **Refs:** [04 §7](../04-securepay-payments.md#7-refunds).

- [ ] **V1-P3-T21 · Auto-refund orphans** · lane: L-PAY · features: PAY-10
  - **Do:** Implement `autoRefundOrphan(tx, payment, reason)`, used by T08. It refunds a full payment that has no fundable milestone. It posts **fund** to `suspense:unmatched` and then **refund_init** from suspense, so the ledger stays balanced, and notifies the client with the copy key `securepay.autoRefunded`.
  - **Accept:** Edge cases 5 and 6 end with a refund issued and suspense back to 0 once the refund is processed.
  - **Test:** covered in `applyChargeSuccess.test.ts`, plus `orphan.test.ts` for ledger balance.
  - **Refs:** [04 §11](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3).

- [ ] **V1-P3-T22 · Receipts** · lane: L-PAY · features: PAY-08
  - **Do:**
    - Migration: sequence `receipt_seq`, with the yearly prefix applied in code (`GW-2026-000123`).
    - `issueReceipt(tx, kind, ref)` for payment, payout and refund receipts. Lines use copy label keys. A payment receipt shows the milestone, processing fee and total. A payout receipt shows the gross, GigWura fee and net.
    - Company clients (`client_entity_type` is company, NGO or government) get the neutral note `receipts.whtNote` (D-003).
    - Act 772 disclosures go in the footer: business name, contact, and a refund policy link.
    - Server-rendered HTML receipt page at `/receipts/[id]`, with a print stylesheet so the browser can "Save as PDF". No PDF library in V1.
  - **Accept:**
    - Every successful payment, payout and processed refund has exactly one receipt.
    - Receipt numbers are unique and have no gaps under concurrency. Note that a Postgres sequence can skip a number when a transaction rolls back. If the business needs strictly gapless numbers, use a counter table updated under a row lock instead, and record the choice as decision D-019.
    - Only the related user can view a receipt.
  - **Test:** `receipts.test.ts`; RLS `receipts.test.ts`.
  - **Refs:** [03 §2.6](../03-data-model.md#26-money-details-in-04).

- [ ] **V1-P3-T23 · Daily reconcile job and payments-health API** · lane: L-PAY · features: PAY-02, PAY-04
  - **Do:** Build `/api/cron/reconcile` as described in [04 §4.3 item 5](../04-securepay-payments.md#43-invariants-checked-by-tests-and-the-daily-reconcile):
    - Fetch the last 48 h of transactions and transfers, paginated.
    - Match each one by reference. Missing `fund` or `payout_success` entries go to `safety_events`, and funding is triggered automatically for any missed `charge.success`.
    - Check the ledger invariants 1–4.
    - Compare `GET /balance` with `cash:paystack`. The comparison is informational in test mode.
    - Prune `webhook_events` and `rate_limits` older than 30 days.

    Add a server function `getPaymentsHealth()` that returns counts: payments stuck in pending, payouts processing for more than 1 h, on-hold payouts, failed refunds, suspense balance, last reconcile result, and the balance delta. P7 builds the UI on it.
  - **Accept:** A seeded mismatch (a transaction with no fund entry) is detected and repaired. A ledger imbalance raises an alert.
  - **Test:** `reconcile.test.ts`.
  - **Refs:** [04 §4.3](../04-securepay-payments.md#43-invariants-checked-by-tests-and-the-daily-reconcile).

- [ ] **V1-P3-T24 · Webhook simulator and dry-run scripts** · lane: L-PAY · features: n/a (tooling)
  - **Do:**
    - `scripts/webhook-simulator.ts`: `pnpm webhook:sim <event> --ref <reference> [--amount] [--status] [--url]`. It builds realistic payloads (charge.success, transfer.*, refund.*), signs them with the test secret and posts them.
    - `scripts/reconcile-dry-run.ts`: prints mismatches without repairing anything.
    - Document both in `README` under "Payments in local dev", including the `cloudflared tunnel` option.
  - **Accept:** The local J2 journey can be completed with only the simulator, without a public URL.
  - **Test:** `webhook-simulator.test.ts` (signature validates against the T07 route).
  - **Refs:** [04 §10](../04-securepay-payments.md#10-test-mode-and-mocks).

- [ ] **V1-P3-T25 · Public fee config endpoint** · lane: L-PAY · features: PAY-09
  - **Do:** Add `GET /api/config/public`, which returns `{ platformFeeBps, processingFeeBps, timers: { autoApproveDays, clearanceDays }, limits: { minMilestonePesewas, transferMinPesewas, momoSinglePayoutMaxPesewas } }`. It is cached for 5 minutes. P4 uses it for the proposal fee preview, the service page and the checkout breakdown.
  - **Accept:** It contains no secrets and no other config fields.
  - **Test:** `config-public.test.ts`.
  - **Refs:** [03 §2.3](../03-data-model.md#23-taxonomy-templates-and-configuration).

### Group E: UI ⏳ Design Gate

- [ ] **V1-P3-T26 · Fee breakdown component** · lane: L-PAY · features: PAY-09 · ⏳ Design Gate
  - **Do:** Build `components/securepay/FeeBreakdown.tsx`, with variants `checkout` (milestone, payment processing, total), `freelancer` (price, GigWura fee, you receive) and `compact`. Values come from the shared fee helpers and T25. Every line label is a copy key. Include an info sheet that explains SecurePay (copy `securepay.explainer.*`). The word "escrow" never appears (D-017).
  - **Accept:** Numbers match the 04 §3 example exactly. It is readable at 320 px width and passes an axe check.
  - **Test:** `FeeBreakdown.test.tsx`; Playwright visual snapshot at 360 px.
  - **Refs:** [04 §3](../04-securepay-payments.md#3-fee-maths), [07 copy deck](../07-copy-deck.md).

- [ ] **V1-P3-T27 · Checkout sheet and Confirming states** · lane: L-PAY · features: PAY-01, PAY-07 · ⏳ Design Gate
  - **Do:** Build `components/securepay/CheckoutSheet.tsx`, which uses T11 and T26. States: review breakdown → "Pay GH₵ X with SecurePay" → popup open → Confirming (with the MoMo anti-scam note `securepay.momoPinWarning`) → Funded success → Failed / Cancelled with "Try again" → Still confirming ("We'll notify you"). Add the `/pay/return` page for redirect fallbacks: it reads `ref` and shows the same status.
  - **Accept:** All states can be reached with the mock. The total is shown before Paystack opens. The note "the processing fee is not refunded" is visible before payment.
  - **Test:** Playwright `e2e/j2-buy-package.spec.ts` (checkout part), `e2e/securepay-states.spec.ts` (mock scenarios).
  - **Refs:** [04 §5.2](../04-securepay-payments.md#52-client-browser).

- [ ] **V1-P3-T28 · Wallet page** · lane: L-PAY · features: PAY-03, PAY-04, PAY-06 · ⏳ Design Gate
  - **Do:** Build `(app)/wallet`. It shows four balances: In SecurePay, Clearing (with "available on {date}"), Available, and Paid out. It has a Withdraw button (step-up OTP), a payout history list paginated 25 at a time, clearing items with dates, and a link to receipts. Show the tip `wallet.tip.bankForLarge` when available is above the MoMo cap.
  - **Accept:** The balances equal the `wallets` view. Withdraw is disabled with a reason when there is no verified method, when KYC is not verified, or while a payout is processing.
  - **Test:** Playwright `e2e/wallet.spec.ts`; part of the J2 tail (payout reaches success through the mock).
  - **Refs:** [03 §2.6](../03-data-model.md#26-money-details-in-04).

- [ ] **V1-P3-T29 · Payout method screens** · lane: L-PAY · features: PAY-04 · ⏳ Design Gate
  - **Do:** Build `(app)/wallet/payout-methods`:
    - Choose MoMo (MTN, Telecel Cash, AT Money) or Bank.
    - Enter the number.
    - "Is this you?" name confirmation, using T15 `previewAccountName`.
    - Step-up OTP.
    - Saved. The list shows masked numbers and the default flag, and has a remove option.
    - If the method is held for review, show the review notice.
  - **Accept:** Works with the 0551234987 MTN test number. Copy uses the provider display names from 07, never Paystack codes.
  - **Test:** Playwright `e2e/payout-methods.spec.ts`.
  - **Refs:** [04 §6.1](../04-securepay-payments.md#61-payout-methods).

- [ ] **V1-P3-T30 · Receipts list and receipt page UI** · lane: L-PAY · features: PAY-08 · ⏳ Design Gate
  - **Do:** Build `(app)/receipts`, a list filtered by kind, and the styled `/receipts/[id]` page with a print stylesheet.
  - **Accept:** Printing to PDF gives a clean single page on A4 and Letter. The WHT note is present only for company clients.
  - **Test:** Playwright `e2e/receipts.spec.ts` (print media emulation snapshot).
  - **Refs:** T22.

### Group F: Gate

- [ ] **V1-P3-T31 · Payments Gate verification** · lane: L-PAY + Lead · features: PAY-01 to PAY-10
  - **Do:** Run the full P3 suite against local Supabase plus the mock, then against the **real Paystack test mode** on staging:
    1. Fund a milestone with the MTN test number `055 123 4987`.
    2. Fund another with card `4084 0840 8408 4081`.
    3. Release it, clear it (temporarily set `clearance_days = 0`), and run the payout. Test transfers always succeed.
    4. Run a partial refund using the refund test cards.
    5. Replay a webhook through Paystack's Webhook Events "resend" to prove deduplication.
    6. Run reconcile.

    Record the results in the 00 §8 progress log.
  - **Accept:** Every exit criterion in §5 is ticked.
  - **Test:** `pnpm test:payments` (unit + integration + property), `e2e/securepay-*.spec.ts`, manual staging checklist.
  - **Refs:** [00 §4](../00-DRIVER.md#4-gates).

---

## 4. Interfaces published by P3

| Consumer | Function | Location |
|---|---|---|
| P4 (checkout), P5 (Workroom fund button) | `startFunding` / `fundMilestoneAction`, `usePaystackCheckout`, `CheckoutSheet`, `FeeBreakdown`, `GET /api/config/public` | `packages/server/src/securepay`, `apps/web/src/components/securepay` |
| P5 (approve, auto-approve, retainer), P6 (refund, dispute) | `releaseMilestone(tx, milestoneId, actor)`, `refundMilestone(tx, milestoneId, amount, reason)`, `applyDisputeSplit(tx, milestoneId, split)`, `getMilestoneMoney(tx, milestoneId)`, `executeRefund(refundId)` | `packages/server/src/securepay/index.ts` |
| P6, P7 | `holdUserPayouts`, `releaseUserPayouts`, `getPaymentsHealth()`, `retryPayout(payoutId, adminId)` | `packages/server/src/payouts` |
| All lanes | `enqueueTask`, `cancelTasks`, `registerTaskHandler` | `packages/server/src/scheduler` |

---

## 5. Exit criteria (= Payments Gate)

- [ ] All tasks T01–T31 are ticked.
- [ ] Ledger property tests pass with at least 1,000 random runs. The invariants in 04 §4.3 hold.
- [ ] Every edge case in [04 §11](../04-securepay-payments.md#11-edge-cases-each-has-a-test-in-p3) (items 1–14) has a named passing test.
- [ ] Webhook dedupe and failed-reprocess are proven, including a real Paystack test-mode resend.
- [ ] A real test-mode run on staging works end to end: MoMo funding, card funding, release, clearance, payout and partial refund. Reconcile is clean.
- [ ] The secret key is not in any client bundle (`pnpm check:bundle-secrets`).
- [ ] The word "escrow" appears in no UI string, receipt or Paystack metadata (`pnpm check:copy-banned-words`).
- [ ] The go-live items **L-01 to L-07** in [04 §2.2](../04-securepay-payments.md#22-go-live-outside-v1-code-launch-checklist-l-01-to-l-07) are copied into the P8 launch checklist. They are not done in V1.
- [ ] The status board and progress log are updated (00 §7, §8).
