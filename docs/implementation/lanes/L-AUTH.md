# L-AUTH: W1 lane brief

Status: **Prepared, not launched.** Start only after the Lead records Contracts Freeze and `shared@1.0` exists. The current foundation is not frozen.

You are a GigWura V1 lane agent. The Lead coordinates integration. Work in your own branch `v1/l-auth` and isolated worktree; never in the Lead's working directory.

## Goal and tasks

Implement authenticated users, modes, profile services, freelancer applications, settings and step-up verification.

Phase: `docs/prd/phases/V1-P1-auth-onboarding-profiles.md`. Assigned tasks: V1-P1-T01 through V1-P1-T11
Read each task's Do, Accept and Test criteria. Report evidence; do not tick task boxes yourself.

## Read first

1. `docs/prd/00-DRIVER.md` §§1, 3.5, 5–6.
2. `docs/prd/01-product-requirements.md` and `02-architecture.md`.
3. 03 §2.1, §3.1, §4.
4. 05 (KYC requirements for approval).
5. 07 auth.*, onboarding.*, profile.*, errors.*.
6. Your phase file, `09-agent-playbook.md` §§4–8, and 08 J1 and role fixtures.

## Exclusive ownership

- `packages/server/src/auth/**`
- `packages/server/src/users/**`
- `apps/web/src/server/auth/**`
- `apps/web/src/server/users/**`
- `apps/web/src/app/api/hooks/send-sms/**`

Also own adjacent tests, `e2e/l-auth-*.spec.ts`, new append-only lane migrations, and `apps/web/messages/fragments/l-auth.json`. New migration versions must be unique; create them with Supabase CLI and let the Lead order the merge.

Do not edit `packages/shared/**`, `packages/db/**`, existing migrations, the main catalogue, design system, root tooling, another lane's files, or PRD task status. Send exact shared/schema change requests (what, why, affected callers) to the Lead, then continue unrelated tasks. No product screens until their gate opens.

## Interfaces

Use shared types and database tables; do not redefine them locally. Expose:

- `getSessionUser()`
- `requireMode(mode)`
- `submitApplication(userId)`
- `decideApplication(...)`
- `isSuspended(userId)`
- `requireStepUp(userId, purpose)`

The driver §3.5 wins over conflicting phase/playbook samples. Request missing P0 interfaces before implementation; do not silently invent replacements.

Share the L-MSG SMS adapter contract through the Lead. Do not fork the adapter in the hook. The auth callback/upload routes and proxy are Lead-owned integration surfaces; request their wiring.

## Required validation

Phone normalization; profile completeness; users/profiles/portfolio allow and deny cases; forged admin metadata; SMS signature and caps; application transitions; OTP backend journey.

Run `pnpm verify`, `pnpm test:db` and the assigned E2E specs against local Supabase. No real money or live provider keys. Missing provider credentials use the approved mock/console drivers; real-provider acceptance stays pending. Include negative authorization cases and transaction rollback, not just success responses. Money/auth/KYC changes receive independent review before merging.

## Report to Lead

Return at most 250 words: task IDs with passing evidence; incomplete criteria; shared/schema requests; copy key changes and unresolved placeholders; risks and provider assumptions; branch and final commit. Never merge/push to main yourself. The Lead merges in L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A order after verification.
