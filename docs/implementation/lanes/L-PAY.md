# L-PAY: W1 lane brief

Status: **Prepared, not launched.** Start only after the Lead records Contracts Freeze and `shared@1.0` exists. The current foundation is not frozen.

You are a GigWura V1 lane agent. The Lead coordinates integration. Work in your own branch `v1/l-pay` and isolated worktree; never in the Lead's working directory.

## Goal and tasks

Implement test-mode collection, balanced journal posting, release/refund/split, clearance, payouts, receipts, scheduler handlers and reconciliation.

Phase: `docs/prd/phases/V1-P3-payments-securepay.md`. Assigned tasks: V1-P3-T01 through V1-P3-T25; prepare evidence for T31. T26–T30 remain behind Design Gate; do not close T31 until its full criteria pass.
Read each task's Do, Accept and Test criteria. Report evidence; do not tick task boxes yourself.

## Read first

1. `docs/prd/00-DRIVER.md` §§1, 3.5, 5–6.
2. `docs/prd/01-product-requirements.md` and `02-architecture.md`.
3. 03 §2.5–2.6, §2.9, §3.7–3.10, §4.
4. 04 (all).
5. 07 securepay.*, wallet.*, payouts.*.
6. Your phase file, `09-agent-playbook.md` §§4–8, and 08 payment mocks, property tests, J2/J5.

## Exclusive ownership

- `packages/server/src/ledger/**`
- `packages/server/src/securepay/**`
- `packages/server/src/payouts/**`
- `packages/server/src/paystack/**`
- `packages/server/src/scheduler/**`
- `packages/server/src/receipts/**`
- `apps/web/src/server/payments/**`
- `apps/web/src/app/api/webhooks/paystack/**`
- `apps/web/src/app/api/paystack/**`
- `apps/web/src/app/api/cron/**`

Also own adjacent tests, `e2e/l-pay-*.spec.ts`, new append-only lane migrations, and `apps/web/messages/fragments/l-pay.json`. New migration versions must be unique; create them with Supabase CLI and let the Lead order the merge.

Do not edit `packages/shared/**`, `packages/db/**`, existing migrations, the main catalogue, design system, root tooling, another lane's files, or PRD task status. Send exact shared/schema change requests (what, why, affected callers) to the Lead, then continue unrelated tasks. No product screens until their gate opens.

## Interfaces

Use shared types and database tables; do not redefine them locally. Expose:

- `startFunding(userId,milestoneId) → {accessCode,reference,breakdown}`
- `releaseMilestone(tx,milestoneId,actor)`
- `refundMilestone(tx,milestoneId,amountPesewasOrRemaining,reason)`
- `applyDisputeSplit(tx,milestoneId,split)`
- `createPayouts(userId,trigger)`
- `retryPayout(payoutId,adminId)`
- `releaseHeldPayout(payoutId,adminId)`
- `holdUserPayouts(tx,userId,reason)`
- `releaseUserPayouts(tx,userId,adminId)`
- `getPaymentsHealth()`
- `getMilestoneMoney(milestoneId)`
- `enqueueTask(tx,type,refId,runAt,seq?)`
- `cancelTasks(tx,type,refId)`
- `registerTaskHandler(type,fn)`

The driver §3.5 wins over conflicting phase/playbook samples. Request missing P0 interfaces before implementation; do not silently invent replacements.

Use 00 §3.5 signatures, which override older examples. SQL balancing does not alone enforce at-most-once application: post entries only through a transaction service keyed by idempotency_key; test retries cannot append to prior journal entries. Fail-closed HTTP mock factories are scaffolds, not working Paystack mocks. Lead explicitly assigns e2e/mocks/paystack.ts and scripts/webhook-simulator.ts/reconcile-dry-run.ts to this lane.

## Required validation

Fee conservation; balanced journal and liabilities; duplicate/reordered webhooks; retry reference semantics; concurrent release/refund/payout; signature and transfer approval; all 04 §11 cases; reconciliation and real provider test-mode evidence separately.

Run `pnpm verify`, `pnpm test:db` and the assigned E2E specs against local Supabase. No real money or live provider keys. Missing provider credentials use the approved mock/console drivers; real-provider acceptance stays pending. Include negative authorization cases and transaction rollback, not just success responses. Money/auth/KYC changes receive independent review before merging.

## Report to Lead

Return at most 250 words: task IDs with passing evidence; incomplete criteria; shared/schema requests; copy key changes and unresolved placeholders; risks and provider assumptions; branch and final commit. Never merge/push to main yourself. The Lead merges in L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A order after verification.
