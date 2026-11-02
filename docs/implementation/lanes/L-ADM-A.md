# L-ADM-A: W1 lane brief

Status: **Prepared, not launched.** Start only after the Lead records Contracts Freeze and `shared@1.0` exists. The current foundation is not frozen.

You are a GigWura V1 lane agent. The Lead coordinates integration. Work in your own branch `v1/l-adm-a` and isolated worktree; never in the Lead's working directory.

## Goal and tasks

Implement admin route guards, scoped actions, audited/versioned config and taxonomy changes, user management and the admin primitive shell.

Phase: `docs/prd/phases/V1-P7-admin-console.md`. Assigned tasks: V1-P7-T01 through V1-P7-T08
Read each task's Do, Accept and Test criteria. Report evidence; do not tick task boxes yourself.

## Read first

1. `docs/prd/00-DRIVER.md` §§1, 3.5, 5–6.
2. `docs/prd/01-product-requirements.md` and `02-architecture.md`.
3. 03 §2.3, §2.9, §4.
4. 02 §6.1.
5. 07 admin.*.
6. Your phase file, `09-agent-playbook.md` §§4–8, and P7 scope matrix.

## Exclusive ownership

- `apps/web/src/app/(admin)/**`
- `packages/server/src/admin/**`
- `apps/web/src/server/admin/**`

Also own adjacent tests, `e2e/l-adm-a-*.spec.ts`, new append-only lane migrations, and `apps/web/messages/fragments/l-adm-a.json`. New migration versions must be unique; create them with Supabase CLI and let the Lead order the merge.

Do not edit `packages/shared/**`, `packages/db/**`, existing migrations, the main catalogue, design system, root tooling, another lane's files, or PRD task status. Send exact shared/schema change requests (what, why, affected callers) to the Lead, then continue unrelated tasks. No product screens until their gate opens.

## Interfaces

Use shared types and database tables; do not redefine them locally. Expose:

- `requireAdmin(scope)`
- `writeAudit(tx,actor,action,target,before,after,reason)`
- `getConfig() (30-second server cache)`
- `adminAction(...)`

The driver §3.5 wins over conflicting phase/playbook samples. Request missing P0 interfaces before implementation; do not silently invent replacements.

Use app_metadata role and scopes, revalidate for privileged mutations. Admin JWTs do not bypass database grants; authorized server operations use the service DB connection. Lead explicitly assigns scripts/create-admin.ts to this lane. Use unstyled primitives while Design Gate remains closed.

## Required validation

Non-admin/insufficient-scope denial for every action/route; ignored user_metadata privilege claims; config history and audit atomicity; reason required; current authority validation; admin fee change snapshots on new contracts once downstream engine exists.

Run `pnpm verify`, `pnpm test:db` and the assigned E2E specs against local Supabase. No real money or live provider keys. Missing provider credentials use the approved mock/console drivers; real-provider acceptance stays pending. Include negative authorization cases and transaction rollback, not just success responses. Money/auth/KYC changes receive independent review before merging.

## Report to Lead

Return at most 250 words: task IDs with passing evidence; incomplete criteria; shared/schema requests; copy key changes and unresolved placeholders; risks and provider assumptions; branch and final commit. Never merge/push to main yourself. The Lead merges in L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A order after verification.
