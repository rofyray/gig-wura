# L-KYC: W1 lane brief

Status: **Prepared, not launched.** Start only after the Lead records Contracts Freeze and `shared@1.0` exists. The current foundation is not frozen.

You are a GigWura V1 lane agent. The Lead coordinates integration. Work in your own branch `v1/l-kyc` and isolated worktree; never in the Lead's working directory.

## Goal and tasks

Implement mock and Smile ID providers, verification sessions/results, safe webhooks, duplicate-ID protection, credentials and restricted categories.

Phase: `docs/prd/phases/V1-P2-identity-verification.md`. Assigned tasks: V1-P2-T01 through V1-P2-T11
Read each task's Do, Accept and Test criteria. Report evidence; do not tick task boxes yourself.

## Read first

1. `docs/prd/00-DRIVER.md` §§1, 3.5, 5–6.
2. `docs/prd/01-product-requirements.md` and `02-architecture.md`.
3. 03 §2.2, §3.13, §4.
4. 05 (all).
5. 07 kyc.*, credentials.*.
6. Your phase file, `09-agent-playbook.md` §§4–8, and 08 §3.3, §4.1.

## Exclusive ownership

- `packages/server/src/kyc/**`
- `apps/web/src/server/kyc/**`
- `apps/web/src/app/api/webhooks/smileid/**`

Also own adjacent tests, `e2e/l-kyc-*.spec.ts`, new append-only lane migrations, and `apps/web/messages/fragments/l-kyc.json`. New migration versions must be unique; create them with Supabase CLI and let the Lead order the merge.

Do not edit `packages/shared/**`, `packages/db/**`, existing migrations, the main catalogue, design system, root tooling, another lane's files, or PRD task status. Send exact shared/schema change requests (what, why, affected callers) to the Lead, then continue unrelated tasks. No product screens until their gate opens.

## Interfaces

Use shared types and database tables; do not redefine them locally. Expose:

- `startVerification(userId,input)`
- `markSubmitted(verificationId,providerJobId)`
- `applyKycResult(result)`
- `getMyVerificationStatus(userId)`
- `resolveManualReview(...)`
- `submitCredential(userId,input)`
- `reviewCredential(adminId,id,decision)`
- `hasBadge(userId,badge)`
- `assertSubcategoryAllowed(userId,subcategoryId)`

The driver §3.5 wins over conflicting phase/playbook samples. Request missing P0 interfaces before implementation; do not silently invent replacements.

Use mock without sandbox credentials. Never fetch/store card images, selfies or raw provider payloads. HMAC helpers must stay server-only; request them from the Lead instead of putting secrets into isomorphic shared exports.

## Required validation

Every mock outcome 0–7; result mapping and name matching; valid/invalid signatures; retry limits; duplicate-ID uniqueness; mandatory image-never-persisted assertion against DB and logs.

Run `pnpm verify`, `pnpm test:db` and the assigned E2E specs against local Supabase. No real money or live provider keys. Missing provider credentials use the approved mock/console drivers; real-provider acceptance stays pending. Include negative authorization cases and transaction rollback, not just success responses. Money/auth/KYC changes receive independent review before merging.

## Report to Lead

Return at most 250 words: task IDs with passing evidence; incomplete criteria; shared/schema requests; copy key changes and unresolved placeholders; risks and provider assumptions; branch and final commit. Never merge/push to main yourself. The Lead merges in L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A order after verification.
