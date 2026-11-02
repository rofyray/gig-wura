# V1-P5 · Contracts, Workroom and Messaging

> **Version:** V1 · **Status:** ⬜ Not started · **Lanes:** L-MSG (W1, backend), L-CON (W3)
> Read first: [00-DRIVER](../00-DRIVER.md) · [01 PRD](../01-product-requirements.md) · [02 Architecture](../02-architecture.md) · [03 Data model](../03-data-model.md) (§2.5, §2.7, §3.5–3.7) · [04 SecurePay](../04-securepay-payments.md) · [07 Copy deck](../07-copy-deck.md) · [08 Testing](../08-testing-qa.md)

---

## 1. Goal

Two verified people can agree terms, work together in one Workroom, move money through SecurePay one milestone or cycle at a time, and talk in realtime. Every step leaves an audit trail. Monthly retainers renew without help from the GigWura team.

**Feature IDs:** CON-01 to CON-07, WRK-01, WRK-02, MSG-01 to MSG-04 (from [the research catalogue](../../GigWura-Feature-Research.md#68-contracts-and-payment-types-con)).

**Journeys closed by this phase:** J2 (buy a package), J3 (post a job and hire), J4 (monthly retainer). J5, J7 and J8 are closed in P6, but they depend on this phase.

**Out of scope (see [future/](../future/)):**
- Contract change requests, share draft and delivery extensions (CON-08 to CON-10, V1.5)
- Tips and bonuses (CON-11, V1.5)
- Hourly contracts (CON-12, V2)
- Tasks, annotations, calls and the document vault (WRK-04 to WRK-07, V2)
- WhatsApp Business API notifications and push notifications (MSG-05 and MSG-06, V1.5)
- Voice notes (MSG-09, V2)
- Pre-contract attachments (see the decision below)

---

## 2. Dependencies, gates and ownership

| Item | Detail |
|---|---|
| Depends on | P0 (Contracts Freeze). L-MSG starts in W1. L-CON needs P3 (Payments Gate) and P4 (L-SRV checkout hook, L-JOB proposals). |
| Gates | ⏳ **Design Gate** applies to tasks marked UI. **Payments Gate** applies to every task that moves money (T14 onwards). |
| L-MSG owns | `packages/server/src/{messaging,notify}/**`, `apps/web/src/server/{messaging,notify}/**` |
| L-CON owns | `packages/server/src/contracts/**`, `apps/web/src/server/contracts/**`, `apps/web/src/app/(app)/{workroom,messages,notifications}/**` |
| Calls into P3 (L-PAY) | `startFunding(userId, milestoneId)`, `releaseMilestone(tx, milestoneId, actor)`, `refundMilestone(tx, milestoneId, amountPesewas, reason)`, `createPayouts(userId, trigger)` |
| Calls into P6 (L-TRUST) | `openReviewWindow(tx, contractId)`, which P6 defines. Until P6 merges, L-CON calls a no-op stub exported from `packages/server/src/reviews/index.ts`. The Lead creates that stub in P0 or at the start of W3. |
| Registers sweeper handlers (scheduler owned by L-PAY) | `expire_offer`, `requirements_deadline`, `auto_approve`, `remind_approval`, `open_cycle`, `remind_funding`, `drain_outbox` |

### 2.1 Interfaces this phase exposes (frozen names)

```ts
// packages/server/src/messaging/index.ts   (L-MSG)
export function getOrCreatePairConversation(a: string, b: string, context?: { jobId?: string; serviceId?: string; proposalId?: string }): Promise<Conversation>;
export function createContractConversation(tx: Tx, contractId: string): Promise<Conversation>;
export function sendMessage(senderId: string, conversationId: string, body: string, attachments?: AttachmentRef[]): Promise<Message>;
export function postSystemMessage(tx: Tx, conversationId: string, type: SystemMessageType, params: Record<string, string>): Promise<void>;
export function maskContactInfo(text: string, opts: { hasContract: boolean }): { text: string; masked: boolean; matches: ContactMatchKind[] };
export function isBlockedBetween(a: string, b: string): Promise<boolean>;

// packages/server/src/notify/index.ts      (L-MSG)
export function notify(tx: Tx, userId: string, type: NotifType, params: Record<string, string>, channels?: { email?: boolean; sms?: boolean }): Promise<void>;

// packages/server/src/contracts/index.ts   (L-CON)
export function createServiceOrder(clientId: string, serviceId: string, tierKey: 'basic' | 'standard' | 'premium'): Promise<{ contractId: string; milestoneId: string }>;
export function sendOffer(actorId: string, input: SendOfferInput): Promise<Offer>;
export function acceptOffer(freelancerOrClientId: string, offerId: string): Promise<{ contractId: string }>;
export function submitRequirements(clientId: string, contractId: string, answers: RequirementAnswer[]): Promise<void>;
export function submitDelivery(freelancerId: string, milestoneId: string, input: DeliveryInput): Promise<void>;
export function approveDelivery(clientId: string, milestoneId: string): Promise<void>;
export function requestRevision(clientId: string, milestoneId: string, feedback: string): Promise<void>;
export function endContract(actorId: string, contractId: string, reasonCode: string, note?: string): Promise<void>;
export function pauseRetainer(actorId: string, contractId: string): Promise<void>;
export function resumeRetainer(actorId: string, contractId: string): Promise<void>;
export function cancelRetainer(actorId: string, contractId: string): Promise<{ endsAfterCycle: number }>;
export function openCycle(tx: Tx, contractId: string): Promise<void>;
```

### 2.2 Decisions taken in this phase

- **`maskContactInfo` and `isBlockedBetween` live in P5**, in `packages/server/src/messaging/contactInfo.ts` and `blocks.ts`. L-MSG needs them in W1, before L-TRUST exists. P6 **extends** them without changing their signatures. P6 adds safety-event logging, a strike counter, and reuse of the detector for moderation flags on profiles, services and jobs.
- **No attachments in pair (pre-contract) conversations in V1.** This lowers scam and malware risk and saves storage. Attachments are allowed in contract conversations and deliveries, stored in the `contract-files` bucket. When someone tries to attach a file in a pair chat, the composer shows the copy key `messages.attachmentsAfterHire`.
- **Contract handlers for `auto_approve` and `remind_approval` are registered by L-CON.** [04 §8](../04-securepay-payments.md#8-scheduled-tasks-owned-by-payments) lists them under payments. The money part stays in P3 (`releaseMilestone`), and the orchestration lives here.

---

## 3. Lane L-MSG (W1): messaging and notifications backend

- [ ] **V1-P5-T01 · Conversation service** · lane: L-MSG · features: MSG-01
  - **Do:** Implement `getOrCreatePairConversation` and `createContractConversation`. Sort the user pair so that `user_a < user_b`. Store context (job, service, proposal). Keep `has_contract` true for every pair that has at least one contract, set inside the `acceptOffer` and `createServiceOrder` transactions through an exported `markPairHasContract(tx, a, b)`.
  - **Accept:** Calling it twice for the same pair returns the same row. A contract conversation is unique per contract. A pair conversation started from a job keeps that job as its context.
  - **Test:** unit `conversation.service.test.ts`; integration `conversation.int.test.ts` (local Supabase, unique-constraint race with 2 concurrent calls).
  - **Refs:** [03 §2.7](../03-data-model.md#27-messaging-and-notifications).

- [ ] **V1-P5-T02 · Contact-info detector `maskContactInfo`** · lane: L-MSG · features: MSG-01, TNS-01
  - **Do:** Write a pure function with a test corpus of at least 60 real-world strings. Mask matches with `•••` and return their kinds. If `hasContract` is true, return the text unchanged and set `masked: false`. Detect:
    - Ghana phone and MoMo numbers
    - international numbers
    - emails
    - WhatsApp and Telegram links, plus "whatsapp me on" style phrasing with digits
    - spelled-out digits
    - digit runs split by spaces, dots or dashes
  - **Accept:** All corpus cases pass. Fewer than 2% false positives on a 200-message "normal chat" corpus covering prices, dates, GH₵ amounts, invoice numbers and years.
  - **Test:** unit `contactInfo.test.ts` (corpus fixtures in `packages/server/src/messaging/__fixtures__/contact-corpus.json`).
  - **Refs:** snippet §6.1.

- [ ] **V1-P5-T03 · `sendMessage` and `postSystemMessage`** · lane: L-MSG · features: MSG-01
  - **Do:** Build a server action plus a service. It must:
    - validate with Zod (body 1–4000 chars, trimmed)
    - check that the sender is a participant and not suspended
    - check `isBlockedBetween`
    - apply the rate limit `message:{uid}` (default 30 per minute, 500 per day)
    - mask the text when `has_contract` is false
    - insert the message, then update `last_message` and the recipient's `unread` count
    - call `notify(… 'message_received')`, throttled to one per conversation per 10 minutes
  - `postSystemMessage` writes `system` messages (offer sent, milestone funded, delivery submitted and others) that are rendered from copy keys.
  - **Accept:**
    - A masked message is stored masked. No unmasked copy is persisted anywhere.
    - A blocked pair gets `DomainError('BLOCKED')`.
    - Hitting the rate limit gets `DomainError('RATE_LIMITED')`.
    - A safety hook `onMasked(senderId, conversationId, kinds)` is called. It is a no-op in P5 and is wired to `safety_events` in P6.
  - **Test:** integration `sendMessage.int.test.ts`; RLS `messages.rls.test.ts` (participants read, others denied, no client inserts).
  - **Refs:** [02 §6.2](../02-architecture.md#62-rls-principles-the-full-matrix-is-in-03-4).

- [ ] **V1-P5-T04 · Blocks check `isBlockedBetween`** · lane: L-MSG · features: TNS-02
  - **Do:** Write a query helper over `blocks` that checks both directions, with a request-scoped cache. Export it for `sendOffer`, proposals and invites.
  - **Accept:** It returns true if either user has blocked the other.
  - **Test:** unit and integration `blocks.int.test.ts`.

- [ ] **V1-P5-T05 · Read state and unread counts** · lane: L-MSG · features: MSG-01
  - **Do:** Add the `markConversationRead(conversationId)` action, which upserts `message_reads` and resets `unread[uid]` to 0. Add an inbox query `listConversations(uid, cursor)` that pages 25 at a time, ordered by `updated_at desc`, with each conversation's last message and unread count.
  - **Accept:** The unread badge total equals the sum over the user's conversations. Opening a conversation clears its unread count.
  - **Test:** integration `readState.int.test.ts`.

- [ ] **V1-P5-T06 · Realtime hooks** · lane: L-MSG · features: MSG-01, MSG-02
  - **Do:** Write the client hooks `useConversationMessages(conversationId)` (loads the last 50 messages and listens for INSERTs filtered by `conversation_id`), `useNotifications()` and `useMilestoneRow(milestoneId)` (used by the P3 confirming state). Unsubscribe on unmount and on route change.
  - **Accept:**
    - A new message appears in under 2 seconds on a second device.
    - No more than one channel per open conversation.
    - RLS prevents a non-participant from receiving events (verified with a test JWT).
  - **Test:** integration `realtime.int.test.ts`; E2E covered by J3.
  - **Refs:** snippet §6.2.

- [ ] **V1-P5-T07 · Contract attachments** · lane: L-MSG · features: WRK-02
  - **Do:** Add the `signContractUpload({ contractId, fileName, mime, size })` action. It returns a signed upload URL for `contract-files/{contractId}/{uuid}-{safeName}`. Apply the MIME allowlist and a 10 MB limit, check that the caller is a participant, and limit each contract to 200 files in V1. Add a matching `signContractDownload(path)` action for downloads.
  - **Accept:** A non-participant gets 403. A disallowed MIME type is rejected before upload. The Storage policy also denies direct writes outside the contract's path.
  - **Test:** RLS `storage.contract-files.test.ts`; integration `uploads.int.test.ts`.

- [ ] **V1-P5-T08 · Notify service** · lane: L-MSG · features: MSG-02, MSG-03
  - **Do:** `notify(tx, userId, type, params, channels)`:
    - inserts into `notifications` inside the caller's transaction, using the title and body keys from the `NOTIF_TEMPLATES` map
    - inserts `notification_outbox` rows for email (if `notification_prefs.email[type] !== false` and an email exists) and for SMS (only when `channels.sms` is true, the user's money-events preference is on, and the type is on the SMS allowlist)
  - The SMS allowlist is: `milestone_funded` (shown as "payment received" on the client side), `payout_sent`, `payout_failed` and `dispute_update` when it carries a decision.
  - **Accept:**
    - Every `NotifType` in [03 §6](../03-data-model.md#6-enumerations-postgres-enums-mirrored-in-packagessharedsrcenumsts) has a template entry.
    - A unit test fails if any type is missing.
    - SMS outside the allowlist is refused.
  - **Test:** unit `notify.test.ts`; integration `notify.int.test.ts`.

- [ ] **V1-P5-T09 · Email adapter and templates** · lane: L-MSG · features: MSG-02
  - **Do:** Write an `EmailDriver` interface with `resend` and `console` implementations. Templates are plain, mobile-friendly HTML with inline CSS and a text alternative, rendered from `messages/en-GH.json` keys under `email.*`. Every email carries one action link back to the app. Add an unsubscribe-from-type link that goes to settings.
  - **Accept:** Rendering covers every email-enabled type. The `console` driver prints the subject and text in dev. Resend errors are retried by the outbox.
  - **Test:** unit `emailTemplates.test.ts` (snapshot per type).

- [ ] **V1-P5-T10 · SMS adapter** · lane: L-MSG · features: MSG-03
  - **Do:** Write an `SmsDriver` interface with `arkesel`, `hubtel` and `console` implementations. Normalise numbers to E.164 `+233`. Enforce the daily cap from `platform_config.limits.sms_daily_cap`. Write to `sms_log` with a hashed recipient. The L-AUTH send-sms hook (P1) imports this same adapter.
  - **Accept:**
    - Once the cap is reached, OTP still sends (it is a priority class), but notification SMS are skipped and marked `skipped`.
    - Messages stay under 160 GSM-7 characters.
    - The sender ID comes from the env.
  - **Test:** unit `sms.test.ts` (mocked HTTP); contract test against the Arkesel sandbox if one exists, otherwise a recorded fixture.

- [ ] **V1-P5-T11 · Outbox drainer** · lane: L-MSG · features: MSG-02, MSG-03
  - **Do:** Register the `drain_outbox` handler with the scheduler. Each sweeper run claims up to 50 `pending` rows where `send_after <= now()`, using `FOR UPDATE SKIP LOCKED`, and sends them. Back off on failure: 5 min, then 30 min, then 2 h, then `failed` after 4 attempts.
  - **Accept:** Rows are never sent twice, even with 2 concurrent sweeper runs. Failures do not block other rows.
  - **Test:** integration `outbox.int.test.ts` (concurrency test).
  - **Refs:** snippet §6.3.

- [ ] **V1-P5-T12 · Notification preferences** · lane: L-MSG · features: MSG-02
  - **Do:** Add the `updateNotificationPrefs` action: per-type email toggles plus the SMS money-events toggle. Some types cannot be turned off: `payout_failed` and `account_status`.
  - **Accept:** The prefs are respected by `notify`. Types that cannot be turned off ignore the stored preference.
  - **Test:** unit `prefs.test.ts`.

- [ ] **V1-P5-T13 · WhatsApp support link** · lane: L-MSG · features: MSG-04
  - **Do:** Write a `supportWhatsAppHref(context)` helper. It builds `https://wa.me/{SUPPORT_WHATSAPP_NUMBER}?text=` with a pre-filled message from copy key `support.whatsappPrefill`, plus the contract ID or reference when there is one. It never includes personal data beyond a reference code. Add a `<SupportLink />` component; unstyled is fine before the Design Gate.
  - **Accept:** The link opens WhatsApp with the pre-filled text. It is visible in the footer, the help page, the Workroom overflow menu and every error state that involves money.
  - **Test:** unit `support.test.ts`.

---

## 4. Lane L-CON (W3): contracts engine

- [ ] **V1-P5-T14 · Offer service** · lane: L-CON · features: CON-01, SRV-05, SRV-06
  - **Do:** Implement `sendOffer`. It supports three paths:
    - (a) a freelancer custom offer from a pair chat
    - (b) a client offer from a proposal, pre-filled from `proposals.pricing`
    - (c) a concierge-sourced offer (`source: 'concierge'`)

    It validates `ContractTerms` (§6.4): milestones 1–6, each within `min_milestone_pesewas` and `max_milestone_pesewas`; for monthly, the amount, deliverables (1–10), a `first_cycle_start_date` no earlier than today, and `notice_days >= retainer_notice_days`. It enforces block checks and restricted subcategories (from P2). It sets `expires_at = now + offer_expiry_days`, schedules `expire_offer`, posts a system message with the offer card into the pair conversation and calls `notify(… 'offer_received')`.

    Add `withdrawOffer` and `declineOffer` (with a reason).
  - **Accept:**
    - The default milestone template for a fixed amount X is two milestones of `floor(X/2)` and `X - floor(X/2)`.
    - An expired offer cannot be accepted.
    - The same pair can have only one open offer per proposal.
  - **Test:** unit `offerTerms.test.ts`; integration `offers.int.test.ts`.

- [ ] **V1-P5-T15 · `acceptOffer` creates the contract** · lane: L-CON · features: CON-01, CON-02, CON-03
  - **Do:** One transaction that:
    - locks the offer
    - inserts the contract, snapshotting `platform_fee_bps`, `processing_fee_bps`, `config_version` and `client_entity_type`
    - inserts the milestones: seq 1 is `awaiting_funding` and the rest are `scheduled`. For monthly contracts, cycle 1 gets `cycle_start` and `cycle_end`, and later cycles are created by `openCycle`.
    - creates the contract conversation and calls `markPairHasContract`
    - sets the proposal to `hired` and the offer to `accepted`
    - adds the activity `contract_created`
    - posts a system message
    - notifies both parties (`contract_started`, `milestone_awaiting_funding`)
  - **Accept:**
    - The contract state is `active`.
    - Only the counterpart of the offer's creator can accept.
    - Accepting twice is safe (the second call is a no-op returning the same `contractId`).
  - **Test:** integration `acceptOffer.int.test.ts` (including a double-accept race).

- [ ] **V1-P5-T16 · `createServiceOrder` for P4 checkout** · lane: L-CON · features: CON-01, SRV-04
  - **Do:** Build a contract from the service tier:
    - `one_off`: one milestone equal to the tier price.
    - `monthly`: cycle 1, starting today.

    Snapshot the tier into `description`, and copy `revisions_per_delivery` from the tier. If the service has required questions, the state is `awaiting_requirements` with `requirements.due_at = now + requirements_deadline_days`; otherwise it is `active`. Return `{ contractId, milestoneId }` so P4 can call `startFunding` straight away. Schedule `requirements_deadline`.
  - **Accept:**
    - A paused or unpublished service, or one whose freelancer is unavailable or suspended, raises `SERVICE_NOT_ORDERABLE`.
    - A client cannot order their own service.
  - **Test:** integration `serviceOrder.int.test.ts`.

- [ ] **V1-P5-T17 · Requirements submission and deadline** · lane: L-CON · features: SRV-04
  - **Do:** Implement `submitRequirements`. It validates the answers against `services.requirements`, including file answers uploaded to `contract-files`, and moves the contract `awaiting_requirements → active`. The delivery clock starts here: `due_date = today + delivery_days`. Register the `requirements_deadline` handler: if the requirements are still missing at the deadline, cancel the contract and call `refundMilestone` for the full funded amount with reason `requirements_not_submitted`. Remind the client at 24 hours and 72 hours.
  - **Accept:** The freelancer cannot submit a delivery before the requirements are in. The deadline handler is idempotent.
  - **Test:** integration `requirements.int.test.ts` (time travel using the injected clock from P0).

- [ ] **V1-P5-T18 · Deliveries** · lane: L-CON · features: CON-04, WRK-02
  - **Do:** Implement `submitDelivery`, allowed when the milestone is `funded` or `revision_requested`. It records a message (10–2000 chars), files and links, sets the milestone to `submitted` with `auto_approve_at = now + auto_approve_days`, schedules `auto_approve` and the `remind_approval` tasks on days 3 and 4, posts a system message and calls `notify(client, 'delivery_submitted')`.
  - **Accept:**
    - A delivery with no message, files or links is rejected.
    - Resubmitting replaces the timers (old tasks are `cancelled`).
    - The deliveries list shows every version.
  - **Test:** integration `deliveries.int.test.ts`.

- [ ] **V1-P5-T19 · Approve, revise and auto-approve** · lane: L-CON · features: CON-04
  - **Do:**
    - `approveDelivery` runs in one transaction: it marks the delivery accepted and calls `releaseMilestone(tx, milestoneId, 'client')`. For one-off contracts it then activates the next `scheduled` milestone (`awaiting_funding`, plus a notification) or completes the contract. Both outcomes add activity rows and system messages.
    - `requestRevision` is allowed only while `revisions_used < revisions_per_delivery`, and needs feedback of at least 10 chars. It cancels the timers.
    - The `auto_approve` handler does the same as approval with actor `auto` if the milestone is still `submitted`. `remind_approval` notifies the client with the time left.
    - On completion, call `openReviewWindow(tx, contractId)`.
  - **Accept:**
    - Releasing is never possible from any state other than `submitted`.
    - Auto-approve after an approval is a no-op.
    - Once revisions run out, the UI offers Approve or "Request a refund" (the P6 entry point).
  - **Test:** integration `approval.int.test.ts`; unit tests on the state-machine guards.

- [ ] **V1-P5-T20 · End contract** · lane: L-CON · features: CON-05
  - **Do:** `endContract` is allowed only when no milestone is in `funded`, `submitted`, `revision_requested` or `in_dispute`. If any is, return `DomainError('FUNDED_WORK_OUTSTANDING')` and point to the refund or cancel request flow in P6. It cancels `scheduled` and `awaiting_funding` milestones and sets the state:
    - `cancelled` if nothing was ever funded
    - `ended` otherwise

    It records `ended_by` and `end_reason`, calls `openReviewWindow` if anything was released, and notifies the counterpart.
  - **Accept:** Both parties can end. The reason codes come from the copy deck `contracts.endReasons.*`.
  - **Test:** integration `endContract.int.test.ts`.

- [ ] **V1-P5-T21 · Retainer engine** · lane: L-CON · features: CON-03
  - **Do:**
    - `openCycle(tx, contractId)` creates the next `cycle` milestone. Its `cycle_start` is the previous `cycle_end + 1` and its `cycle_end` is `cycle_start + 1 month - 1 day` (Africa/Accra). Its state is `awaiting_funding`, and its checklist is copied from `monthly.deliverables`.
    - Register an `open_cycle` handler that runs at `next_cycle_start_date - 3 days`.
    - `remind_funding` runs at +2 days and again at the cycle start.
    - If a cycle is still unfunded 7 days after its `cycle_start`, set `contract.state = paused` and notify both parties.
    - `pauseRetainer` and `resumeRetainer` can be used by either party. A paused contract opens no cycles.
    - `cancelRetainer` sets `ends_after_cycle` to the current cycle, or the next one if fewer than `notice_days` remain. No further cycles open. The contract completes after the last cycle is released or refunded.
  - **Accept:** Three cycles run in sequence in a time-travel test. The pause blocks `open_cycle`. Cancelling with notice produces exactly the expected number of cycles.
  - **Test:** integration `retainer.int.test.ts` (time travel); E2E J4.
  - **Refs:** [03 §3.6–3.7](../03-data-model.md#36-contract-contract_state).

- [ ] **V1-P5-T22 · Activity log and system messages** · lane: L-CON · features: CON-06
  - **Do:** Write an `addActivity(tx, contractId, type, actor, payload)` helper, used by every mutation in this phase and by P3 and P6. Map each `activity_type` to a copy key for rendering in the Activity tab. Post a system message to the contract conversation for: funded, delivery submitted, revision requested, released, cycle opened, paused, resumed and cancelled.
  - **Accept:** A test walks the full J3 flow and asserts the ordered activity types.
  - **Test:** integration `activity.int.test.ts`.

- [ ] **V1-P5-T23 · Contract queries for dashboards** · lane: L-CON · features: CON-01, CLT-01
  - **Do:** Server queries:
    - `listMyContracts(uid, { role, state, cursor })`
    - `getContractView(uid, contractId)`, which returns the contract with milestones, the latest delivery, available actions and the fee breakdown per milestone, using `releaseBreakdown` and `fundingBreakdown`
    - `listNeedsYou(uid)`, the action inbox: requirements to submit, milestones to fund, deliveries to review, deliveries due, offers to answer and requests to answer

    P8 dashboards consume these.
  - **Accept:** `availableActions` is derived only from the state machines and roles, and is unit-tested per state.
  - **Test:** unit `availableActions.test.ts`; integration `contractQueries.int.test.ts`.

---

## 5. UI tasks (L-CON unless noted) ⏳ Design Gate

- [ ] **V1-P5-T24 · Workroom shell** · lane: L-CON · features: WRK-01 · ⏳ Design Gate
  - **Do:** Build `/workroom/[contractId]` with a header (title, counterpart, state badge, SecurePay total) and the tabs Messages, Milestones and payments, Deliveries, Files and Activity. Start on the tab that holds the next action. The overflow menu holds Support (WhatsApp), Report and End contract.
  - **Accept:** Works at 360 px. Each tab loads on its own (no single heavy query). Non-participants get a 404.
  - **Test:** E2E smoke in J2 and J3.

- [ ] **V1-P5-T25 · Milestones and payments tab** · lane: L-CON · features: CON-02, CON-03, PAY-01, PAY-09 · ⏳ Design Gate
  - **Do:** Show the milestones and cycles with their state, amount and due date.
    - **Client:** a "Fund with SecurePay" button that calls the P3 `payMilestone` helper, with the breakdown (milestone, payment processing, total). Show the anti-scam note `securepay.momoPinWarning`, the "Confirming your payment" state from `useMilestoneRow`, and links to receipts.
    - **Freelancer:** "You'll receive GH₵ X after the GigWura fee" for each milestone.
  - **Accept:** The breakdown values come from the shared fee helpers. The Paystack popup opens on Android Chrome. Funding updates the tab without a reload.
  - **Test:** E2E J2 and J3 (Paystack mock in CI; test mode on staging).

- [ ] **V1-P5-T26 · Deliveries tab** · lane: L-CON · features: CON-04 · ⏳ Design Gate
  - **Do:**
    - **Freelancer:** a delivery form (message, files with progress and client-side image compression, links).
    - **Client:** the delivery card with Approve, Request revision (showing the revisions left) and "Request a refund" (a P6 entry point), plus an auto-approve countdown ("Approves automatically on Tue 12 Nov").
    - For retainers, show the cycle checklist with tick boxes. The freelancer ticks items, and the client sees them read-only.
  - **Accept:** The countdown uses Africa/Accra. Approve shows a confirmation with the amount being released.
  - **Test:** E2E J2 and J4.

- [ ] **V1-P5-T27 · Offer composer and offer card** · lane: L-CON · features: CON-01 · ⏳ Design Gate
  - **Do:** A composer, opened from a chat ("Send an offer") or a proposal ("Hire"), with presets: one payment, 50/50 milestones, custom milestones (up to 6), or monthly retainer. It shows a live fee preview for both sides. The offer card appears in chat with Accept, Decline and Withdraw, plus an expiry note.
  - **Accept:** Totals always add up. The validation messages come from copy keys.
  - **Test:** E2E J3.

- [ ] **V1-P5-T28 · Requirements form after checkout** · lane: L-CON · features: SRV-04 · ⏳ Design Gate
  - **Do:** After a successful service checkout, send the client to `/workroom/[id]?step=requirements`. Render the text, choice and file questions, and show the deadline.
  - **Accept:** Required questions block submission. The draft is saved locally (offline-tolerant).
  - **Test:** E2E J2.

- [ ] **V1-P5-T29 · Messages inbox and chat** · lane: L-CON (UI) on L-MSG backend · features: MSG-01 · ⏳ Design Gate
  - **Do:** Build `/messages` (list with unread badges, plus search by name) and `/messages/[conversationId]`, along with the chat embedded in the Workroom. The chat includes:
    - an optimistic send
    - the masked-message notice `messages.maskedNotice`, shown to the sender
    - the attachments-after-hire notice
    - a context chip (job or service)
    - Block and Report entry points (actions provided by P6)
  - **Accept:** Messages appear live. The last 50 load first, and older ones load on scroll-up. Works on Fast 3G with a sending state.
  - **Test:** E2E J3 and J7.

- [ ] **V1-P5-T30 · Notifications bell, page and settings** · lane: L-CON (UI) on L-MSG backend · features: MSG-02 · ⏳ Design Gate
  - **Do:** A bell with a live count, a dropdown with the latest 10, `/notifications` with paging and "mark all read", and `/settings/notifications` toggles.
  - **Accept:** Clicking a notification goes to its `href` and marks it read.
  - **Test:** E2E smoke in J3.

- [x] ~~**V1-P5-T31 · Wallet page**~~ · **Moved to P3 (L-PAY)**. See V1-P3-T28 (wallet), V1-P3-T29 (payout methods) and V1-P3-T30 (receipts). This ID is retired; do not reuse it.

---

## 6. Snippets

### 6.1 Contact-info detector (starting point; expand with the corpus)
```ts
// packages/server/src/messaging/contactInfo.ts
const WORD_DIGITS: Record<string, string> = { zero: '0', oh: '0', o: '0', one: '1', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9', double: '', triple: '' };
const SEP = '[\\s.\\-_/()]{0,3}';                                   // tolerate "024 412-34.56", "(024) 4123456"

// Ghana mobile prefixes (MTN, Telecel, AT): 020 023 024 025 026 027 028 050 053 054 055 056 057 059. Accept a leading 0 or +233/233/00233.
const GH_MOBILE = new RegExp(`(?:(?:\\+|00)?233${SEP}|0)${SEP}(?:2|5)${SEP}[0-9](?:${SEP}[0-9]){7}`, 'g');
const GH_LANDLINE = new RegExp(`(?:(?:\\+|00)?233${SEP}|0)${SEP}3${SEP}[0-9](?:${SEP}[0-9]){7}`, 'g');
const INTL = /\+(?!233)[1-9](?:[\s.\-()]{0,2}\d){7,13}/g;
const EMAIL = /[A-Z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\sat\s)\s*[A-Z0-9.-]+\s*(?:\.|\(dot\)|\sdot\s)\s*[A-Z]{2,}/gi;
const LINKS = /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|m\.me|instagram\.com\/direct)\/?\S*/gi;
const INTENT = /\b(?:whats\s?app|watsap|wassap|call|text|sms|reach|momo|send\s+(?:it|money)\s+to|my\s+(?:number|line|momo))\b/i;

function normaliseSpelledDigits(s: string): string {
  // "zero two four, four one two..." -> "024412..." (handles "double five" -> "55")
  return s.replace(/\b(?:double|triple)\s+(\w+)/gi, (_, w) => { const d = WORD_DIGITS[w.toLowerCase()]; return d ? d.repeat(/^double/i.test(_) ? 2 : 3) : _; })
          .replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/gi, (w) => WORD_DIGITS[w.toLowerCase()]);
}

export function maskContactInfo(text: string, opts: { hasContract: boolean }) {
  if (opts.hasContract) return { text, masked: false, matches: [] as ContactMatchKind[] };
  const kinds = new Set<ContactMatchKind>();
  let out = text;
  const mask = (re: RegExp, kind: ContactMatchKind) => { out = out.replace(re, () => { kinds.add(kind); return '•••'; }); };
  mask(LINKS, 'messaging_link'); mask(EMAIL, 'email'); mask(GH_MOBILE, 'gh_mobile'); mask(GH_LANDLINE, 'gh_landline'); mask(INTL, 'intl_phone');
  // Spelled-out digits: check the normalised copy; if it yields a phone match, mask the original digit-word run.
  const spelled = normaliseSpelledDigits(out);
  if (spelled !== out && GH_MOBILE.test(spelled)) { kinds.add('spelled_number'); out = out.replace(/\b(?:(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)[\s,.-]*){6,}/gi, '••• '); }
  GH_MOBILE.lastIndex = 0;
  // Bare 9-10 digit runs next to contact intent words ("whatsapp me 244123456")
  if (INTENT.test(out)) out = out.replace(/\b\d(?:[\s.\-]?\d){8,9}\b/g, () => { kinds.add('digits_with_intent'); return '•••'; });
  return { text: out, masked: kinds.size > 0, matches: [...kinds] };
}
```
**Must not mask:** `GH₵ 1,500.00`, `2,500`, `12/11/2026`, `2026`, `INV-000123`, `GHA-…` (the user should never type this in chat anyway), a 6-digit OTP-looking number without intent words, or `24 hours`.

### 6.2 Realtime chat subscription
```ts
// apps/web/src/hooks/useConversationMessages.ts
'use client';
export function useConversationMessages(conversationId: string) {
  const supabase = useSupabaseBrowser();
  const [messages, setMessages] = useState<Message[]>([]);
  useEffect(() => {
    let active = true;
    supabase.from('messages').select('*').eq('conversation_id', conversationId)
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => { if (active && data) setMessages(data.reverse()); });
    const channel = supabase.channel(`conv:${conversationId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
          (payload) => setMessages((m) => (m.some((x) => x.id === payload.new.id) ? m : [...m, payload.new as Message])))
      .subscribe();
    return () => { active = false; supabase.removeChannel(channel); };
  }, [conversationId, supabase]);
  return messages;
}
```

### 6.3 Outbox drainer (registered with the L-PAY scheduler)
```ts
// packages/server/src/notify/drainOutbox.ts
registerTaskHandler('drain_outbox', async ({ db, clock }) => {
  const rows = await db.execute(sql`
    update notification_outbox set status = 'sending', attempts = attempts + 1
    where id in (select id from notification_outbox where status = 'pending' and send_after <= ${clock.now()}
                 order by created_at limit 50 for update skip locked)
    returning *`);
  for (const row of rows) {
    try {
      if (row.channel === 'email') await email.send(renderEmail(row.template, row.params, row.user_id));
      else await sms.send(await phoneOf(row.user_id), renderSms(row.template, row.params));
      await markOutbox(row.id, 'sent');
    } catch (err) {
      const backoff = [5, 30, 120][row.attempts - 1];
      await (backoff ? retryOutbox(row.id, minutesFrom(clock.now(), backoff), String(err)) : markOutbox(row.id, 'failed', String(err)));
    }
  }
});
```
> Note: `sending` is a transient status. Add it to the `outbox_status` enum, or use `pending` together with a `locked_at` column. The Lead decides in the P0 schema. See the report.

### 6.4 ContractTerms validation (Zod sketch, in `packages/shared`)
```ts
export const contractTermsSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('milestones'), title: z.string().min(5).max(80), description: z.string().min(20).max(2000),
             revisionsPerDelivery: z.number().int().min(0).max(5),
             milestones: z.array(z.object({ title: z.string().min(3).max(80), description: z.string().max(500).optional(),
               amountPesewas: pesewas.min(LIMITS.minMilestone).max(LIMITS.maxMilestone), dueDate: isoDate.optional() })).min(1).max(6) }),
  z.object({ type: z.literal('monthly'), title: z.string().min(5).max(80), description: z.string().min(20).max(2000),
             revisionsPerDelivery: z.number().int().min(0).max(5),
             monthly: z.object({ amountPesewas: pesewas.min(LIMITS.minMilestone).max(LIMITS.maxMilestone),
               deliverables: z.array(z.string().min(3).max(120)).min(1).max(10), firstCycleStartDate: isoDate, noticeDays: z.number().int().min(7).max(30) }) }),
]);
```

---

## 7. E2E specs owned by this phase

| Spec | Covers |
|---|---|
| `e2e/j2-buy-package.spec.ts` | Browse, then order a 3-tier service, then pay with the MoMo test flow (mock in CI), then requirements, delivery, approve, release, clearance (time travel), auto payout, receipt. Reviews are asserted in P6. |
| `e2e/j3-job-hire.spec.ts` | Post a job, then free proposal, chat (realtime on 2 browser contexts), offer 50/50, accept, fund M1, deliver, revision, resubmit, approve, M2 activates, fund, auto-approve (time travel), contract completed |
| `e2e/j4-retainer.spec.ts` | Monthly offer accepted, then cycle 1 funded and delivered with checklist, then `open_cycle` (time travel), cycle 2 funded and released, then pause, resume, cancel with notice, final cycle, completed |

---

## 8. Exit criteria

- [ ] T01 to T31 are ticked under the [00 §6](../00-DRIVER.md#6-definition-of-done) Definition of Done.
- [ ] J2, J3 and J4 pass in CI against local Supabase and the Paystack mock, and pass once on staging in Paystack test mode with the MTN test number `0551234987`.
- [ ] No server code path writes milestone money state except through the P3 functions (checked by grep and code review).
- [ ] Every new table and bucket policy touched here has allowed and denied RLS tests.
- [ ] `listNeedsYou` covers every action-required state in [03 §3](../03-data-model.md#3-state-machines).
- [ ] The status board and progress log in [00](../00-DRIVER.md#7-status-board-the-lead-keeps-this-current) are updated.
