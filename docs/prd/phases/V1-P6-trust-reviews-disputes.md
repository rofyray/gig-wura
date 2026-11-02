# V1-P6 · Trust: Reviews, Refunds, Disputes and Safety

> **Version:** V1 · **Status:** ⬜ Not started · **Lane:** L-TRUST (W3)
> Read first: [00-DRIVER](../00-DRIVER.md) · [01 PRD](../01-product-requirements.md) (D-002, D-008, J5, J7, J8) · [03 Data model](../03-data-model.md) (§2.5 requests, §2.8, §3.10 to §3.12) · [04 SecurePay](../04-securepay-payments.md) (§4.2 split, §7 refunds) · [V1-P5](V1-P5-contracts-workroom-messaging.md) · [07 Copy deck](../07-copy-deck.md)

---

## 1. Goal

Every review comes from a real, paid contract and is published double-blind. Refunds and cancellations never happen silently: they need a response, and when nobody answers they go to a person. Disputes reach a written human decision within 7 days. The platform makes off-platform payment harder, lets people report and block, warns them about scams, and suspends accounts fairly, with a stated reason and a way for the user to get their earned money out.

**Feature IDs:** REP-01 to REP-05, DSP-01 to DSP-05, TNS-01 to TNS-07.

**Journeys closed by this phase:**
- J5: refund then dispute
- J7: off-platform attempt blocked
- J8: account suspension

**Out of scope (see [future/](../future/)):**
- Private feedback (REP-06), GigWura Score (REP-07), client reputation panel (REP-08), rehire rate (REP-09)
- Dispute outcome PDF (DSP-06)
- Formal arbitration (DSP-07)
- Warnings and appeals system UI (TNS-08). V1 has an appeal *contact*, not a workflow.
- AI-use disclosure (TNS-09), advanced fraud signals (TNS-10)

---

## 2. Dependencies, gates and ownership

| Item | Detail |
|---|---|
| Depends on | P5 engine tasks T14 to T23. P3 money functions (Payments Gate). P5 L-MSG messaging (`maskContactInfo`, `isBlockedBetween`, `notify`). |
| Gates | The Design Gate applies to UI tasks. The admin decision UI is in P7 (L-ADM-B). This phase provides the services it calls. |
| L-TRUST owns | `packages/server/src/{reviews,disputes,safety}/**`, `apps/web/src/server/{reviews,disputes,safety}/**`, plus UI routes `apps/web/src/app/(app)/workroom/[contractId]/(trust)/**` (request, dispute and review panels mounted by the P5 Workroom through slots), `apps/web/src/app/(app)/account/suspended/**` and `apps/web/src/components/trust/**` |
| Calls into P3 | `refundMilestone(tx, milestoneId, amountPesewas, reason)`, `applyDisputeSplit(tx, milestoneId, toFreelancerPesewas, toClientPesewas)`, `holdUserPayouts(userId, reason)`, `releaseUserPayouts(userId)` |
| Calls into P5 | `addActivity`, `postSystemMessage`, `notify`, `isBlockedBetween`, `maskContactInfo` (extended here, signature unchanged) |
| Exposes | `openReviewWindow(tx, contractId)`, which replaces the P5 stub. Also `decideDispute(adminId, disputeId, decision)`, `suspendUser(adminId, userId, reason)` and `unsuspendUser(adminId, userId)`, all used by P7. |
| Registers sweeper handlers | `publish_reviews`, `escalate_request`, `dispute_response_deadline` |

---

## 3. Reviews

- [ ] **V1-P6-T01 · `openReviewWindow`** · lane: L-TRUST · features: REP-01
  - **Do:** When P5 completes or ends a contract with at least one released milestone, this function does three things:
    - Sets `contracts.review_window_closes_at = now + review_window_days` (default 14).
    - Schedules `publish_reviews` for that contract at window close.
    - Notifies both parties (`review_received` is used later; this prompt uses the copy key `reviews.prompt`).
  - **Accept:**
    - It is idempotent.
    - A contract with nothing released gets no window.
  - **Test:** integration `reviewWindow.int.test.ts`.

- [ ] **V1-P6-T02 · `submitReview` (sealed)** · lane: L-TRUST · features: REP-01, REP-03
  - **Do:** A server action that checks four things:
    - The reviewer is a participant.
    - The window is open.
    - The reviewer has no existing review for this contract (unique on `contract_id, reviewer_id`).
    - The ratings match the direction:
      - `client_to_freelancer`: `{quality, communication, timeliness, value}`
      - `freelancer_to_client`: `{communication, clarity, payment_promptness}`
      - Each rating is an integer from 1 to 5.

    `overall` is the mean rounded to 1 decimal place. The text is 10 to 1000 characters and is checked with `maskContactInfo` (masking applies, because reviews are public). The review is inserted with `status = 'sealed'`.
  - **Accept:**
    - A sealed review is visible only to its author (RLS).
    - Submitting twice raises `REVIEW_EXISTS`.
  - **Test:** RLS `reviews.rls.test.ts`; integration `submitReview.int.test.ts`.

- [ ] **V1-P6-T03 · Double-blind publishing** · lane: L-TRUST · features: REP-02
  - **Do:** When the second party submits, publish both reviews in the same transaction. The `publish_reviews` handler at window close publishes any sealed review that is still waiting. Publishing does three things:
    - Sets `published_at`.
    - Refreshes the aggregates (T05).
    - Notifies the reviewee (`review_received`).
  - **Accept:**
    - Neither party can see the other's review before publication, by any route: RLS, server actions or notifications.
    - The publish job is idempotent.
  - **Test:** integration `publishReviews.int.test.ts` (both orders of submission plus time travel).
  - **Refs:** snippet §8.2.

- [ ] **V1-P6-T04 · Reply to a review** · lane: L-TRUST · features: REP-04
  - **Do:** The reviewee can post one public reply of 10 to 600 characters. It can't be edited in V1. Contact info is masked.
  - **Accept:** A second reply raises `REPLY_EXISTS`.
  - **Test:** integration `reviewReply.int.test.ts`.

- [ ] **V1-P6-T05 · Aggregates refresh** · lane: L-TRUST · features: REP-01
  - **Do:** On publish or hide, recompute these from published reviews:
    - `freelancer_profiles.stats.rating_avg` and `rating_count`
    - `client_profiles.stats.rating_avg` and `reviews_count`
    - `services.stats` (for contracts with `source = 'service'`)

    Also update `freelancer_snapshot` and `client_snapshot` through the P4 snapshot refresher (enqueue a `refresh_snapshots` task).
  - **Accept:** Averages match a recomputation from scratch in a property test.
  - **Test:** unit `aggregates.test.ts`; integration.

- [ ] **V1-P6-T06 · Review reporting and hiding** · lane: L-TRUST · features: REP-05
  - **Do:** "Report review" creates a `reports` row (T13). `hideReview(adminId, reviewId, reason)` is the service P7 calls. It sets `status = 'hidden'` with `hidden_reason`, refreshes the aggregates and writes `audit_logs`.
  - **Accept:**
    - A hidden review vanishes from public reads.
    - The author still sees it, marked as hidden.
  - **Test:** integration `hideReview.int.test.ts`.

---

## 4. Cancellation and refund requests

- [ ] **V1-P6-T07 · `createContractRequest`** · lane: L-TRUST · features: DSP-01, DSP-03
  - **Do:** Two request types:
    - `refund_milestone`: raised by the client on a milestone that is `funded`, `submitted` or `revision_requested`. It is a full refund by default. A partial refund is between GH₵ 10 and the amount still held.
    - `cancel_contract`: raised by either party.

    Each request needs a reason code (from `trust.requestReasons.*`) and a note of 20 to 1000 characters. It sets `respond_by = now + response_window_days` (default 3) and schedules `escalate_request`. It also pauses the milestone's `auto_approve` task so the money can't release while the request is open, and notifies the counterpart (`request_received`). Only one open request is allowed per milestone.
  - **Accept:**
    - A request on a released milestone is rejected.
    - The auto-approve pause holds, which a time-travel test proves.
  - **Test:** integration `requests.int.test.ts`.

- [ ] **V1-P6-T08 · Respond to a request** · lane: L-TRUST · features: DSP-02, DSP-03
  - **Do:**
    - **Accept:** a refund request calls `refundMilestone(tx, …)`. A cancel request ends or cancels the contract through P5 `endContract` rules, refunding any funded but undelivered milestones in full.
    - **Decline:** needs a note. The requester can then escalate.
    - **Withdraw:** the requester can withdraw. Withdrawing resumes the auto-approve timer, starting a fresh `auto_approve_days` from the moment of withdrawal.
  - **Accept:**
    - Every outcome adds an activity row, a system message and notifications.
    - **There is no code path that accepts a request automatically** (enforced by a unit test over the state machine table).
  - **Test:** integration `respondRequest.int.test.ts`; unit `requestMachine.test.ts`.

- [ ] **V1-P6-T09 · Escalation (`escalate_request` handler)** · lane: L-TRUST · features: DSP-02
  - **Do:** When a request reaches `respond_by` and is still `open`, set it to `escalated` and open a dispute (T10) with `state = 'under_review'`. Add the note `no_response_from_counterparty` and tell both parties.
  - **Accept:** The handler is idempotent. The dispute appears in the P7 queue with its target decision date.
  - **Test:** integration `escalation.int.test.ts` (time travel).

---

## 5. Disputes

- [ ] **V1-P6-T10 · `openDispute`** · lane: L-TRUST · features: DSP-04, DSP-05
  - **Do:** A dispute can be opened from a declined request (by the requester), by escalation (T09), or directly by either party on a milestone that is `funded`, `submitted` or `revision_requested`.
    - It needs a reason code, a statement of 50 to 3000 characters, and up to 10 evidence files in the `dispute-evidence` bucket.
    - It runs in one transaction: milestone to `in_dispute`, contract to `in_dispute`, all milestone timers cancelled, `amount_pesewas` set to the amount held, `target_decision_at = now + dispute_decision_target_days`, `state = 'awaiting_response'`, and `dispute_response_deadline` scheduled.
    - It notifies both parties and posts a system message.
  - **Accept:**
    - The money stays in the hold while the dispute is open, and the ledger is unchanged.
    - A second dispute on the same milestone is rejected.
  - **Test:** integration `openDispute.int.test.ts`; RLS `disputes.rls.test.ts`, `storage.dispute-evidence.test.ts`.

- [ ] **V1-P6-T11 · Dispute response and deadline** · lane: L-TRUST · features: DSP-04
  - **Do:** The other party submits a response: a statement and evidence. The state then moves to `under_review`. The `dispute_response_deadline` handler moves the dispute to `under_review` with the note `no_response` if nobody responds. After submitting, either party may add one extra evidence note (up to 3 files) until the decision.
  - **Accept:** The state transitions follow [03 §3.11](../03-data-model.md#311-dispute-dispute_state).
  - **Test:** integration `disputeResponse.int.test.ts`.

- [ ] **V1-P6-T12 · `decideDispute` (service used by the P7 UI)** · lane: L-TRUST · features: DSP-04, DSP-05
  - **Do:** The admin, who needs the `support` or `super` scope, records `outcome`, `to_freelancer_pesewas`, `to_client_pesewas` and a rationale of at least 50 characters. The two amounts must add up to `amount_pesewas`.
    - Call `applyDisputeSplit(tx, milestoneId, toFreelancer, toClient)` in one transaction.
    - The processing fee is not refunded by default. A checkbox, `refund_processing_fee`, adds it to the client side as an extra refund line; this is a P3 extension parameter.
    - Set the dispute to `decided`, then `closed` once the money operations are queued.
    - Move the contract to its next state: `active` if more milestones remain, otherwise `completed` or `ended`. Call `openReviewWindow` where it applies.
    - Notify both parties by in-app, email and SMS (`dispute_update`).
    - Write an `audit_logs` row.
  - **Accept:**
    - The ledger balances after a 60/40 split (J5).
    - Decided disputes are immutable.
  - **Test:** integration `decideDispute.int.test.ts` (100/0, 0/100 and 60/40); ledger property test hook from P3.

- [ ] **V1-P6-T13 · Dispute timeline for participants** · lane: L-TRUST · features: DSP-04 · ⏳ Design Gate
  - **Do:** A Workroom panel showing the dispute status, a "decision expected by" date, both statements and evidence (signed URLs), the decision and its rationale, plus the WhatsApp support link.
  - **Accept:** Works at 360 px. Evidence opens without download prompts for images and PDFs.
  - **Test:** E2E J5.

---

## 6. Safety

- [ ] **V1-P6-T14 · Extend masking with safety events and strikes** · lane: L-TRUST · features: TNS-01
  - **Do:** Implement the P5 `onMasked` hook. It does three things:
    - Inserts a `safety_events` row (`contact_info_masked`, with kinds and conversation, **never the masked text**).
    - Increments a 30-day rolling count per user.
    - At 3 or more events in 30 days, flags the user for admin review (they appear in the P7 user list filter "Safety flags"). At 6 or more, it auto-restricts messaging to contract conversations only. It never auto-suspends.

    Reuse the detector as a **moderation flag** on profile bios, service descriptions, job descriptions and proposal cover letters. Those texts are flagged for moderation rather than silently masked. Exception: proposals are masked (they are pre-contract messages in effect).
  - **Accept:** J7: a phone number typed in a pre-contract chat is masked, the sender sees the notice, a safety event is logged, and no unmasked copy exists anywhere.
  - **Test:** integration `safetyEvents.int.test.ts`; E2E J7.

- [ ] **V1-P6-T15 · Reports** · lane: L-TRUST · features: TNS-02
  - **Do:** Add the `createReport({ targetType, targetId, reasonCode, details })` action.
    - Target types: user, service, job, message or review.
    - Rate limit: 10 per day.
    - Dedupe: one open report per reporter per target.
    - It notifies the moderation queue (P7).

    Reason codes come from `trust.reportReasons.*`: scam, off_platform_payment, harassment, fake_profile, inappropriate_content, copyright, other.
  - **Accept:**
    - The reporter cannot read other users' reports.
    - Message reports capture a reference to the message, not a copy.
  - **Test:** RLS `reports.rls.test.ts`; integration.

- [ ] **V1-P6-T16 · Blocks** · lane: L-TRUST · features: TNS-02
  - **Do:** Add the `blockUser` and `unblockUser` actions. A block does five things:
    - Hides the blocked user's services and jobs from the blocker's browse results (a filter in the P4 queries, through an exported `excludeBlockedIds(uid)`).
    - Prevents new messages, offers, proposals and invites in both directions (enforced through P5 `isBlockedBetween` everywhere those are created).
    - Sets `conversations.blocked_by`.
    - Leaves existing contracts untouched. Their Workroom chat stays open, because money may be in SecurePay.
    - Shows a notice in the Workroom suggesting support.
  - **Accept:** Every creation path is covered by a test.
  - **Test:** integration `blocks.int.test.ts` (offers, proposals, messages, invites).

- [ ] **V1-P6-T17 · Suspension service** · lane: L-TRUST · features: TNS-07
  - **Do:**
    - **`suspendUser(adminId, userId, { reasonCode, message })`** runs in one transaction. It:
      - sets `users.status = 'suspended'` and `suspension = {reason_code, message, at, by, appeal_contact}` (the appeal contact is the support email plus the WhatsApp link)
      - sets `freelancer_profiles.published = false`, pauses published services and closes open jobs
      - withdraws open proposals and offers
      - calls `holdUserPayouts(userId, 'suspended')`
      - writes `audit_logs`
      - sends `notify(… 'account_status', email + SMS)`

      Active contracts are not cancelled automatically. Each one goes to the admin disputes queue as an "account suspended, contract review" item.
    - **`unsuspendUser`** reverses visibility, but does not restore withdrawn proposals.
    - **`releaseUserPayouts`** (P3), which the admin calls after review, lets earned funds be paid out even while the account stays suspended (J8).
  - **Accept:**
    - A suspended user can sign in, sees `/account/suspended` with the reason and the appeal contact, and can view the wallet and request a withdrawal. Nothing else is available.
    - Server actions return `ACCOUNT_SUSPENDED`.
    - RLS write policies deny writes (`is_suspended`).
  - **Test:** integration `suspension.int.test.ts`; RLS `suspension.rls.test.ts`; E2E J8.

- [ ] **V1-P6-T18 · Rate limits for trust-sensitive actions** · lane: L-TRUST · features: TNS-06
  - **Do:** Configure the limits below and add them to `platform_config.limits`, so they are admin-editable. The bucket keys use `consume_rate_limit()` from P0. Each limit hit logs a `rate_limited` safety event, sampled at 1 in 10.

    | Action | Limit |
    |---|---|
    | Messages | 30 per minute and 500 per day |
    | Proposals | 20 per day (in addition to the monthly allowance) |
    | Offers | 20 per day |
    | Reports | 10 per day |
    | Reviews | 10 per day |
    | Dispute opens | 3 per day |
  - **Accept:** Each limit has a test.
  - **Test:** integration `rateLimits.int.test.ts`.

- [ ] **V1-P6-T19 · Anti-scam banners** · lane: L-TRUST · features: TNS-03 · ⏳ Design Gate
  - **Do:** A `<SafetyNote variant="…" />` component with copy keys `safety.notes.*`, placed in five spots:
    - the SecurePay checkout ("GigWura will never ask for your MoMo PIN")
    - payout methods ("We'll only ever pay you to an account in your verified name")
    - the first message in any pair conversation ("Keep payments on GigWura to stay protected")
    - the offer composer
    - the job post form (no "pay to apply")
  - **Accept:** Each banner can be dismissed per session. The checkout and payout banners can't be dismissed.
  - **Test:** E2E assertions in J2 and J7.

- [ ] **V1-P6-T20 · Community guidelines and reason codes** · lane: L-TRUST · features: TNS-04
  - **Do:** Define the canonical moderation and suspension reason codes in `packages/shared/src/trust/reasons.ts`, through a Lead change request, because `packages/shared` belongs to the Lead. Cover prohibited services: academic cheating, fake reviews or followers, account selling, adult content, MLM and "pay to apply", and anything illegal. Ship a `/guidelines` page that renders copy from 07. P8 owns the final legal polish.
  - **Accept:** Every reason code has a copy key. The guidelines page renders and links from the footer, onboarding and report dialogs.
  - **Test:** unit `reasons.test.ts` (each code has a copy key).

---

## 7. UI tasks ⏳ Design Gate

- [ ] **V1-P6-T21 · Review form and display** · lane: L-TRUST · features: REP-01 to REP-04 · ⏳ Design Gate
  - **Do:**
    - **Review prompt:** shown on contract completion, as a Workroom banner and a notification. A form with star inputs per dimension and text with a character count. Explain double-blind publishing (`reviews.sealedExplainer`).
    - **Profile reviews list:** paged 10 at a time, showing the reply and a report link.
    - **Service page:** the review summary.
  - **Accept:** Star inputs work with the keyboard and screen readers.
  - **Test:** E2E J2 (both reviews published).

- [ ] **V1-P6-T22 · Request and dispute flows in the Workroom** · lane: L-TRUST · features: DSP-01 to DSP-05 · ⏳ Design Gate
  - **Do:**
    - "Request a refund" (full or partial amount) and "Cancel contract" sheets.
    - A request card with Accept and Decline for the counterpart and a response countdown.
    - "Escalate to GigWura" after a decline.
    - The dispute open form with an evidence uploader.
    - Each step states what happens to the money (copy key `trust.moneyStatus.*`).
  - **Accept:** The amounts shown come from the shared fee helpers. Refund timing copy is shown ("can take up to 10 working days").
  - **Test:** E2E J5.

- [ ] **V1-P6-T23 · Report and block dialogs** · lane: L-TRUST · features: TNS-02 · ⏳ Design Gate
  - **Do:** Report dialogs on profiles, services, jobs, messages and reviews. A block confirmation that explains the effects. A list of blocked users in settings, with unblock.
  - **Accept:** Reachable within 2 taps from chat and profile.
  - **Test:** E2E J7 (report after the masked message).

- [ ] **V1-P6-T24 · Suspended account screen** · lane: L-TRUST · features: TNS-07 · ⏳ Design Gate
  - **Do:** `/account/suspended` shows the reason message, the appeal contact (email plus WhatsApp), the wallet balance summary with "Withdraw available funds" (enabled once an admin releases holds) and a link to the guidelines. All other routes redirect here for suspended users.
  - **Accept:** The tone follows the 07 voice rules: plain and respectful.
  - **Test:** E2E J8.

---

## 8. Snippets

### 8.1 Escalation handler
```ts
// packages/server/src/disputes/escalate.ts
registerTaskHandler('escalate_request', async ({ db, ref }) => db.transaction(async (t) => {
  const r = await lockRequest(t, ref.id);
  if (!r || r.status !== 'open' || r.respond_by > t.now()) return;           // answered, withdrawn or re-scheduled
  await setRequestStatus(t, r.id, 'open', 'escalated');
  const d = await openDisputeInternal(t, { contractId: r.contract_id, milestoneId: r.milestone_id, requestId: r.id,
    openedBy: r.requested_by, reasonCode: r.reason_code, statement: r.note, initialState: 'under_review', note: 'no_response_from_counterparty' });
  await addActivity(t, r.contract_id, 'request_escalated', 'system', { requestId: r.id, disputeId: d.id });
  await notifyBoth(t, r.contract_id, 'dispute_update', { disputeId: d.id, status: 'under_review' });
}));
```

### 8.2 Review publish logic
```ts
// packages/server/src/reviews/publish.ts
export async function publishIfReady(t: Tx, contractId: string, opts: { windowClosed: boolean }) {
  const reviews = await t.select().from(reviewsTbl).where(and(eq(reviewsTbl.contractId, contractId), eq(reviewsTbl.status, 'sealed'))).for('update');
  const bothIn = reviews.length === 2;
  if (!bothIn && !opts.windowClosed) return;                                    // stay sealed: double-blind
  for (const r of reviews) {
    await t.update(reviewsTbl).set({ status: 'published', publishedAt: t.now() }).where(eq(reviewsTbl.id, r.id));
    await notify(t, r.revieweeId, 'review_received', { contractId });
    await enqueueTask(t, 'refresh_snapshots', r.revieweeId, t.now());
  }
  await refreshAggregates(t, reviews.map((r) => r.revieweeId));
}
// submitReview -> insert sealed -> publishIfReady(t, contractId, { windowClosed: false })
// publish_reviews task -> publishIfReady(t, contractId, { windowClosed: true })
```

### 8.3 Suspension guard (server action wrapper extension)
```ts
// in the P0 action() wrapper; P6 adds the allowlist for suspended users
const SUSPENDED_ALLOWED = new Set(['getWallet', 'requestWithdrawal', 'signOut', 'getMySuspension', 'exportMyData']);
if (ctx.user.status === 'suspended' && !SUSPENDED_ALLOWED.has(actionName)) throw new DomainError('ACCOUNT_SUSPENDED');
```

---

## 9. E2E specs owned by this phase

| Spec | Covers |
|---|---|
| `e2e/j5-refund-dispute.spec.ts` | Delivered milestone, then the client requests a partial refund, the freelancer declines, the client escalates, the dispute opens with evidence, the freelancer responds, the admin (P7 UI) decides 60/40, then the ledger balances, refund queued, released portion clearing, both parties notified, written outcome visible |
| `e2e/j7-off-platform.spec.ts` | Pre-contract chat: "call me 024 412 3456" and "zero two four…" are masked, the notice shows, a safety event is logged, the user reports and blocks, and messaging is then blocked. After a contract exists, a number is not masked in the contract chat. |
| `e2e/j8-suspension.spec.ts` | Admin suspends a freelancer who has an available balance. The freelancer sees the reason and appeal contact, services are hidden and payouts held. The admin releases holds, the freelancer withdraws, and the payout succeeds (mock). |
| Also asserts in `e2e/j2-buy-package.spec.ts` | Double-blind reviews: the first review is not visible, the second submission publishes both, and the aggregates update |

---

## 10. Exit criteria

- [ ] T01 to T24 are ticked per [00 §6](../00-DRIVER.md#6-definition-of-done).
- [ ] J5, J7 and J8 pass in CI. The review assertions in J2 pass.
- [ ] A unit test proves that the request state machine has no automatic accept transition.
- [ ] A `grep` audit confirms that no code stores unmasked pre-contract message text or masked fragments in logs or `safety_events`.
- [ ] The dispute decision always produces a balanced ledger, proven by the P3 property tests running the split sequences.
- [ ] Status board and progress log are updated.
