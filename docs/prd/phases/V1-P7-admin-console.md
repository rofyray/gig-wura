# V1-P7 · Admin Console (Ops)

> **Version:** V1 · **Status:** ⬜ Not started · **Lanes:** L-ADM-A (W1, shell and config), L-ADM-B (W3, queues)
> Read first: [00-DRIVER](../00-DRIVER.md) · [01 PRD](../01-product-requirements.md) (D-008, D-010) · [02 Architecture §6.1](../02-architecture.md#61-authentication-and-roles) · [03 Data model](../03-data-model.md) · [04 SecurePay](../04-securepay-payments.md) · [05 Identity](../05-identity-verification.md) · [V1-P6](V1-P6-trust-reviews-disputes.md)

---

## 1. Goal

A small ops team can run the V1 marketplace from one console. They approve freelancers within 48 hours, verify identities and credentials, moderate content, decide disputes, keep money moving, and run concierge matching. Every action is permission-checked and written to an append-only audit log.

**Feature IDs:** ADM-01 to ADM-09. This phase also supports VER-04, DIS-05 (concierge) and DSP-04.

**Out of scope:**
- Marketplace analytics dashboards (ADM-10, V1.5). V1 ships basic counts only (T18).
- Fine-grained role management UI (ADM-11, V1.5). V1 has fixed scopes.
- Campaigns and broadcasts (ADM-12, V2).

**Design note:** the admin UI uses the **component kit from [06](../06-design-system.md) §5** (BoardUI on React Aria, including Table for queues). It **can be built before the Design Gate**. A reskin after the Design Gate is optional, and a P8 task covers it only if time allows.

---

## 2. Dependencies, gates and ownership

| Item | Detail |
|---|---|
| Depends on | P0 for L-ADM-A. L-ADM-B needs P1 (applications), P2 (KYC and credentials), P3 (payments ops), P4 (moderation, concierge), P5 (contracts) and P6 (disputes, suspension, reports). |
| L-ADM-A owns (W1) | `apps/web/src/app/(admin)/**`, `packages/server/src/admin/**`, `apps/web/src/server/admin/**` |
| L-ADM-B owns (W3) | The same directories, after L-ADM-A has merged (00 §3.2) |
| Calls into | P1 `decideApplication`. P2 `resolveManualReview`, `reviewCredential`. P3 `releaseHeldPayout`, `retryPayout`, `retryRefundWithDetails`, `resolveSuspense`, `holdUserPayouts`, `releaseUserPayouts`, reconcile results. P4 `moderateService`, `moderateJob`, concierge services. P6 `decideDispute`, `hideReview`, `suspendUser`, `unsuspendUser`, `handleReport`. |
| Rule | Admin screens never write to tables directly. Every mutation goes through the owning domain's service, wrapped in `adminAction` (T02). |

### 2.1 Scopes

| Scope | Can |
|---|---|
| `support` | View users and contracts, handle reports, decide disputes, run concierge, add notes |
| `moderation` | Applications queue, services and jobs moderation, reports, hide reviews |
| `finance` | Payments ops, payout holds and retries, refunds, reconcile, read config |
| `super` | Everything, plus the config editor, taxonomy editor, admin management, suspensions and overrides |

These scopes are carried in the JWT `app_metadata.admin_scopes` and are set only with the service role.

---

## 3. Lane L-ADM-A (W1): shell, guard, config, taxonomy, audit

- [ ] **V1-P7-T01 · Admin route group and guard** · lane: L-ADM-A · features: ADM-01
  - **Do:** Build `(admin)/admin/**` in three layers:
    - Next.js middleware redirects anyone without `app_metadata.role = 'admin'` to `/`.
    - The layout checks the role again on the server through `getAdminContext()`.
    - Each page declares the scope it needs.

    Add a nav with these sections: Dashboard, Applications, Verification, Moderation, Reports, Disputes, Payments, Concierge, Users, Config, Taxonomy, Audit log. A section is hidden if the admin lacks its scope. Set `noindex`, show a "STAGING" ribbon from the env, and add a session timeout banner.
  - **Accept:**
    - Non-admins get a redirect, and every admin server action rejects them.
    - Missing a scope gives a 403 page.
  - **Test:** E2E `admin-guard.spec.ts` (anon, normal user, admin without scope, super); unit `adminContext.test.ts`.
  - **Refs:** snippet §6.1.

- [ ] **V1-P7-T02 · `adminAction` wrapper and audit log** · lane: L-ADM-A · features: ADM-09
  - **Do:** A higher-order wrapper `adminAction(scope, schema, handler, { requireReason })`. It:
    - validates the input
    - checks the scope
    - requires a reason of at least 10 characters on destructive or money actions
    - runs the domain service inside a transaction
    - writes `audit_logs` in the same transaction: actor, scopes, action, target, compact `before` and `after` JSON (secrets and PII redacted) and the reason

    Add a database trigger that denies `UPDATE` and `DELETE` on `audit_logs` for every role except a migration role.
  - **Accept:**
    - Every admin mutation in this phase uses the wrapper (enforced by an ESLint rule `no-raw-admin-mutation` or a code review checklist).
    - Audit rows can't be changed.
  - **Test:** integration `audit.int.test.ts`; SQL test that the update and delete denial works.

- [ ] **V1-P7-T03 · Admin bootstrap and management** · lane: L-ADM-A · features: ADM-01
  - **Do:**
    - `scripts/create-admin.ts --email --scopes` uses the service role to set `app_metadata` and is idempotent.
    - A `super`-only page lists the admins and lets a super admin grant or revoke scopes, with an audit entry. Changes take effect on the next token refresh, and the page says so.
  - **Accept:** The script works against local and staging. A super admin cannot revoke their own super scope if they are the last one.
  - **Test:** integration `adminManagement.int.test.ts`.

- [ ] **V1-P7-T04 · Config editor** · lane: L-ADM-A · features: ADM-08
  - **Do:** A form over `platform_config`: fees (bps, also shown as %), timers, limits and flags.
    - Validate with the shared Zod schema.
    - Show the change as a diff before saving.
    - Saving increments `version` and writes `platform_config_history` plus an audit entry.
    - Add a "history" view with a "restore this version" button, which makes a new version.
    - Show a warning that new values apply to **new** contracts only (fee and config snapshot) and to timers scheduled from now on.
  - **Accept:**
    - An invalid value such as a negative timer, or a fee above 3000 bps, can't be saved.
    - Every change is audited.
  - **Test:** integration `config.int.test.ts`; E2E `admin-config.spec.ts`.

- [ ] **V1-P7-T05 · Taxonomy and templates editor** · lane: L-ADM-A · features: ADM-07
  - **Do:** CRUD for categories, subcategories (including `restricted_to`) and job and service templates. The fields are copy keys, not free text. The UI shows the resolved English string and warns when a key is missing from `en-GH.json`. You can't delete a subcategory while it is in use; archive it instead with an `archived` flag. **The `archived` flag is not in 03 yet.** See the report, because it needs a Lead change request.
  - **Accept:** Reordering persists. Restricted-subcategory changes take effect immediately on publish and proposal checks.
  - **Test:** integration `taxonomy.int.test.ts`.

- [ ] **V1-P7-T06 · User management** · lane: L-ADM-A · features: ADM-01
  - **Do:**
    - **Search:** name, email, phone (the last 4 digits are enough), handle, or user ID.
    - **Filters:** mode, status, KYC status, application status, and "safety flags" (from P6 T14).
    - **User detail:**
      - profile and modes
      - KYC status, with masked ID only
      - badges
      - contracts list
      - wallet summary
      - payouts
      - safety events (types and counts only)
      - reports against the user
      - admin notes
    - **Actions:** suspend and unsuspend through P6 `suspendUser` and `unsuspendUser` (requires a reason). Add a note.
    - **Notes storage:** `admin_notes(id, target_user_id, author_id, body, created_at)`. **This table is not in 03 yet** (see the report). Notes are append-only.
  - **Accept:**
    - No page shows a full Ghana Card number, full payout account number or card image.
    - Search returns in under 1 second on seed data with 5k users.
  - **Test:** integration `userSearch.int.test.ts`; E2E covered by J8.

- [ ] **V1-P7-T07 · Audit log viewer** · lane: L-ADM-A · features: ADM-09
  - **Do:** A paged list with filters for actor, action, target and date. The detail view shows before and after JSON. A `super`-only CSV export covers the last 90 days.
  - **Accept:** Read-only. It loads in under 1 second for 10k rows.
  - **Test:** E2E smoke.

- [ ] **V1-P7-T08 · Admin primitives** · lane: L-ADM-A · features: ADM-01
  - **Do:** Build these reusable components inside `(admin)/_components`:
    - `DataTable`: server-paginated, with sortable columns and filters in the URL query string
    - `DetailDrawer`
    - `ReasonDialog`: reason codes plus free-text reason
    - `AmountCell`: uses `formatGHS`
    - `SlaBadge`: on time, due soon or overdue
    - `ConfirmMoneyAction`: shows the exact amounts and needs the amount typed in to confirm when it is over GH₵ 1,000
  - **Accept:** Keyboard-navigable. Every queue in L-ADM-B uses these components.
  - **Test:** component tests `adminPrimitives.test.tsx`.

---

## 4. Lane L-ADM-B (W3): operational queues

- [ ] **V1-P7-T09 · Applications queue** · lane: L-ADM-B · features: ADM-03, ACC-06
  - **Do:**
    - **List:** `application_status = 'submitted'`, oldest first, with an SLA badge against `application_target_hours` (48 h).
    - **Detail:** profile preview as the public will see it, portfolio, KYC status and checks summary, credentials, safety flags, and duplicate-account hints (same ID hash or same payout account).
    - **Actions:** Approve, Request changes (multi-select `application reason` codes plus a note) or Reject, through P1 `decideApplication`.
    - **Override:** approving without verified KYC requires the `super` scope and a reason.
  - **Accept:**
    - The decision notifies the freelancer and updates `published`.
    - The queue count is shown in the nav.
  - **Test:** integration; E2E J1 (admin approves).

- [ ] **V1-P7-T10 · Verification queue** · lane: L-ADM-B · features: ADM-02, VER-01, VER-04
  - **Do:** Two tabs.
    - **(a) KYC manual review:** `kyc_verifications.status = 'manual_review'`. Show `verified_name` against the profile name, the checks, the attempts and duplicate hints. Mark it verified or failed with a reason, through P2 `resolveManualReview`. Images are never shown, because none are stored.
    - **(b) Credentials:** submitted ICAG, ACCA, CIMA, CITG and CIMG entries. Show the member number and a link-out to the public register (ICAG member verification, ACCA "Check an ACCA member"). The evidence file opens through a signed URL that expires in 5 minutes. Verify it with an expiry date (default: 31 Dec of the current year) or reject it with a note.
  - **Accept:** Verifying a credential grants the badge immediately. Restricted categories unlock.
  - **Test:** integration `verificationQueue.int.test.ts`; E2E J1 (credential verified).

- [ ] **V1-P7-T11 · Moderation queue: services and jobs** · lane: L-ADM-B · features: ADM-03, SRV-07, JOB-07, TNS-05
  - **Do:** List items in `pending_review`, with flags from the P6 detector (contact info, prohibited keywords). Show a preview as the public will see it. Actions are approve, request changes (reason codes from `trust` reasons) or reject (jobs), through P4 `moderateService` and `moderateJob`.
  - **Accept:**
    - Approval publishes and notifies.
    - The SLA target is 24 h, shown as a badge.
  - **Test:** integration; E2E J1 (service published) and J3 (job opened).

- [ ] **V1-P7-T12 · Reports queue** · lane: L-ADM-B · features: ADM-03, TNS-02
  - **Do:** List open reports, grouped by target. Show the target preview: for messages, the reported message plus 5 messages of context (an audit entry `viewed_conversation_context` is written). The actions are:
    - dismiss
    - hide review (P6 `hideReview`)
    - unpublish a service or close a job
    - restrict messaging
    - suspend user (P6)
    - add note
  - **Accept:** Handling a report records the action. The reporter gets a neutral notification ("We've reviewed your report").
  - **Test:** integration `reportsQueue.int.test.ts`; E2E J7.

- [ ] **V1-P7-T13 · Disputes queue and decision UI** · lane: L-ADM-B · features: ADM-04, DSP-04
  - **Do:**
    - **Queue:** disputes in `under_review` or `awaiting_response`, ordered by `target_decision_at`, with an SLA badge. It also includes the "account suspended, contract review" items from P6 T17.
    - **Detail view:**
      - Contract summary, milestone and its amount in SecurePay.
      - The deliveries (files through signed URLs).
      - The Workroom message history, read-only.
      - Both statements and evidence, plus the activity timeline.
      - A split calculator: slider and inputs, always summing to `amount_pesewas`, previewing the freelancer's net after the platform fee and the client's refund.
      - A "refund processing fee" checkbox and a rationale of at least 50 characters.
    - **Submission:** calls P6 `decideDispute` through `ConfirmMoneyAction`.
  - **Accept:**
    - The decision is irreversible.
    - The preview numbers equal the posted ledger amounts (J5).
  - **Test:** E2E J5 (admin decides 60/40); integration.

- [ ] **V1-P7-T14 · Payments ops** · lane: L-ADM-B · features: ADM-05
  - **Do:** Tabs:
    - **Payouts:** `on_hold`, `failed` and stuck `processing` (over 24 h). Actions: release a hold with a reason (P3 `releaseHeldPayout`), retry (P3 `retryPayout`), and view the payout method (masked).
    - **Refunds:** `needs_attention` and `failed`. Action: retry with customer details (P3 `retryRefundWithDetails`).
    - **Flagged payments:** amount mismatch, `suspense:unmatched` and orphan auto-refunds. Action: resolve (P3 `resolveSuspense`) with a mandatory note.
    - **Reconcile:** the latest daily run, with matched and mismatched rows, `cash:paystack` against the Paystack balance (informational in test mode), and a "run dry-run now" button.
    - **User holds:** list users with held payouts (`holdUserPayouts`) and release them (`releaseUserPayouts`).
  - **Accept:**
    - Every money action requires the `finance` scope, a reason, and the `ConfirmMoneyAction` amount check.
    - Each action produces an audit row.
  - **Test:** integration `paymentsOps.int.test.ts`; E2E J8 (release holds).

- [ ] **V1-P7-T15 · Payments health panel** · lane: L-ADM-B · features: ADM-05
  - **Do:** One page of counts and SQL-view figures:
    - payments by status in the last 24 h and 7 days
    - funding success rate
    - median time from funded to payout
    - payouts by status
    - webhook failures and signature failures in the last 24 h
    - sweeper last run, lag and failed tasks
    - outbox backlog
    - SMS sent today against the cap
  - **Accept:** It loads in under 2 seconds. It shows a red state when the sweeper lag is over 15 minutes, or when there are webhook failures or reconcile mismatches.
  - **Test:** integration `health.int.test.ts`.

- [ ] **V1-P7-T16 · Concierge pipeline** · lane: L-ADM-B · features: ADM-06, DIS-05
  - **Do:** A kanban or list by `concierge_status`: new, shortlisting, sent, hired, closed.
    - **Request detail:** need, budget and timeline hints, contact preference, plus a "Message on WhatsApp" link to the client's number when given.
    - **Shortlist:** a builder that searches published freelancers using the P4 search with filters, adds 2 to 3 of them with a note each, and sends the shortlist through P4 concierge services. The client gets `concierge_shortlist` with profile links. Each shortlisted freelancer gets a pair conversation, created with `getOrCreatePairConversation(client, freelancer, { conciergeRequestId })`, containing a system message. Offers that come from it carry `source = 'concierge'`.
    - **Guests:** a guest request with no account gets a sign-up link that carries the request ID.
    - **Statuses:** mark hired or closed.
  - **Accept:** J6 passes end to end. The time from new to sent is tracked (median shown on T18).
  - **Test:** E2E `e2e/j6-concierge.spec.ts`.

- [ ] **V1-P7-T17 · Contract lookup** · lane: L-ADM-B · features: ADM-01
  - **Do:** Find a contract by ID, payment reference, payout reference or user. The read-only contract view shows milestones, payments, the ledger postings for each milestone, activity and conversation (opening it writes an audit entry `viewed_conversation`). This is support's main tool.
  - **Accept:** Searching by a Paystack reference (`gw-ms-…` or `gw-po-…`) finds the contract.
  - **Test:** integration.

- [ ] **V1-P7-T18 · Basic counts dashboard** · lane: L-ADM-B · features: ADM-10 (partial)
  - **Do:** The admin home page shows:
    - total users by mode
    - freelancers by application status
    - published services
    - open jobs
    - contracts by state
    - funded and released totals (test mode)
    - open disputes and the dispute rate
    - median time to hire (job published to first contract)
    - median application decision time
    - concierge median time to shortlist
    - queue counts with links
  - **Accept:** All figures come from SQL views (`admin_stats_*`) and are refreshed on load.
  - **Test:** integration on seed data.

---

## 5. E2E specs touching this phase

| Spec | Admin part |
|---|---|
| `e2e/j1-freelancer-onboarding.spec.ts` | Applications queue approve, credential verify, service moderation approve |
| `e2e/j3-job-hire.spec.ts` | Job moderation approve |
| `e2e/j5-refund-dispute.spec.ts` | Dispute decision 60/40 |
| `e2e/j6-concierge.spec.ts` | **Owned here.** A guest submits a request, the admin shortlists 3, the client signs up and sees the shortlist, messages one freelancer, receives an offer, and the hire continues as in J3. |
| `e2e/j7-off-platform.spec.ts` | Report handled |
| `e2e/j8-suspension.spec.ts` | Suspend, release holds, unsuspend |
| `e2e/admin-guard.spec.ts`, `admin-config.spec.ts` | **Owned here** |

---

## 6. Snippets

### 6.1 Admin guard (middleware plus server check)
```ts
// apps/web/src/middleware.ts (excerpt)
if (req.nextUrl.pathname.startsWith('/admin')) {
  const { data: { user } } = await supabase.auth.getUser();           // refreshes session cookie
  if (user?.app_metadata?.role !== 'admin') return NextResponse.redirect(new URL('/', req.url));
}

// packages/server/src/admin/context.ts
import 'server-only';
export type AdminScope = 'support' | 'moderation' | 'finance' | 'super';
export async function getAdminContext(required?: AdminScope) {
  const user = await getSessionUser();                                 // verified via supabase.auth.getUser(), never trust a client claim
  const meta = user?.app_metadata ?? {};
  if (meta.role !== 'admin') throw new DomainError('FORBIDDEN');
  const scopes = new Set<AdminScope>(meta.admin_scopes ?? []);
  if (required && !scopes.has(required) && !scopes.has('super')) throw new DomainError('MISSING_SCOPE');
  return { adminId: user.id, scopes: [...scopes] };
}

// packages/server/src/admin/adminAction.ts
export const adminAction = <S extends z.ZodTypeAny, R>(scope: AdminScope, schema: S,
  handler: (input: z.infer<S>, ctx: { adminId: string; tx: Tx }) => Promise<{ result: R; audit: AuditEntry }>,
  opts: { requireReason?: boolean } = {}) =>
  async (raw: unknown & { reason?: string }) => {
    const ctx = await getAdminContext(scope);
    const input = schema.parse(raw);
    if (opts.requireReason && (!raw.reason || raw.reason.trim().length < 10)) throw new DomainError('REASON_REQUIRED');
    return db.transaction(async (tx) => {
      const { result, audit } = await handler(input, { adminId: ctx.adminId, tx });
      await tx.insert(auditLogs).values({ actorId: ctx.adminId, scopes: ctx.scopes, reason: raw.reason ?? null, ...redact(audit) });
      return result;
    });
  };
```

---

## 7. Exit criteria

- [ ] T01 to T18 are ticked per [00 §6](../00-DRIVER.md#6-definition-of-done).
- [ ] Every admin mutation goes through `adminAction` and writes an audit row. This is verified by an integration test that runs each action and counts the audit rows.
- [ ] No admin page or API response contains a full ID number, a full account number or any image from the KYC provider (verified with a grep test over API responses in the E2E suite).
- [ ] J6 passes. The admin steps in J1, J3, J5, J7 and J8 pass.
- [ ] The status board and progress log are updated.
