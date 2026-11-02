# L-MSG: W1 lane brief

Status: **Prepared, not launched.** Start only after the Lead records Contracts Freeze and `shared@1.0` exists. The current foundation is not frozen.

You are a GigWura V1 lane agent. The Lead coordinates integration. Work in your own branch `v1/l-msg` and isolated worktree; never in the Lead's working directory.

## Goal and tasks

Implement pair/contract conversations, participant-safe messages, masking, blocking, unread state, transactional notifications and adapter-backed outbox delivery.

Phase: `docs/prd/phases/V1-P5-contracts-workroom-messaging.md`. Assigned tasks: V1-P5-T01 through V1-P5-T13, backend/headless portions only. Realtime hook and support-link integration is delivered via the Lead; product screens remain W3.
Read each task's Do, Accept and Test criteria. Report evidence; do not tick task boxes yourself.

## Read first

1. `docs/prd/00-DRIVER.md` §§1, 3.5, 5–6.
2. `docs/prd/01-product-requirements.md` and `02-architecture.md`.
3. 03 §2.7 and §4.
4. 02 outbox conventions.
5. 07 messages.*, notifications.*, email/SMS templates.
6. Your phase file, `09-agent-playbook.md` §§4–8, and 08 J7.

## Exclusive ownership

- `packages/server/src/messaging/**`
- `packages/server/src/notify/**`
- `apps/web/src/server/messaging/**`
- `apps/web/src/server/notify/**`

Also own adjacent tests, `e2e/l-msg-*.spec.ts`, new append-only lane migrations, and `apps/web/messages/fragments/l-msg.json`. New migration versions must be unique; create them with Supabase CLI and let the Lead order the merge.

Do not edit `packages/shared/**`, `packages/db/**`, existing migrations, the main catalogue, design system, root tooling, another lane's files, or PRD task status. Send exact shared/schema change requests (what, why, affected callers) to the Lead, then continue unrelated tasks. No product screens until their gate opens.

## Interfaces

Use shared types and database tables; do not redefine them locally. Expose:

- `getOrCreatePairConversation(a,b,context)`
- `getContractConversation(contractId)`
- `sendMessage(senderId,conversationId,body,attachments)`
- `postSystemMessage(tx,conversationId,type,params)`
- `maskContactInfo(text,{hasContract})`
- `isBlockedBetween(a,b)`
- `markRead(userId,conversationId)`
- `setHasContract(a,b)`
- `notify(tx,userId,type,params,{email?,sms?})`

The driver §3.5 wins over conflicting phase/playbook samples. Request missing P0 interfaces before implementation; do not silently invent replacements.

Register drain_outbox through registerTaskHandler. Email/SMS default to console drivers. Do not log OTPs or recipient contact data. Request shared masking changes through the Lead; no local duplicate shared contract.

## Required validation

Masking corpus; conversation participants and blocks; attachment authorization; notification rollback; read ownership; concurrent outbox claims/recovery; preferences and atomic daily SMS cap; J7 backend.

Run `pnpm verify`, `pnpm test:db` and the assigned E2E specs against local Supabase. No real money or live provider keys. Missing provider credentials use the approved mock/console drivers; real-provider acceptance stays pending. Include negative authorization cases and transaction rollback, not just success responses. Money/auth/KYC changes receive independent review before merging.

## Report to Lead

Return at most 250 words: task IDs with passing evidence; incomplete criteria; shared/schema requests; copy key changes and unresolved placeholders; risks and provider assumptions; branch and final commit. Never merge/push to main yourself. The Lead merges in L-PAY → L-AUTH → L-KYC → L-MSG → L-ADM-A order after verification.
