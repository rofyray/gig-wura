# 04 · SecurePay and Payments (Paystack Ghana)

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md). This doc is owned by lane **L-PAY** and implemented in [V1-P3](phases/V1-P3-payments-securepay.md).
> Paystack facts were verified against the official docs, the OpenAPI spec and support articles on 2026-11-01. Facts marked **[U]** are unverified and must be confirmed in test mode or with Paystack support.

---

## 1. Model in one paragraph

1. The client pays for **one milestone or one monthly cycle at a time** through Paystack, using MoMo, a card or a bank transfer.
2. The money lands in **GigWura's Paystack balance**. GigWura's internal **double-entry ledger** records it as held for that milestone ("in SecurePay").
3. When the client approves the delivery, or it auto-approves, the ledger **releases** the amount minus the platform fee to the freelancer's **clearing** balance.
4. After the clearance period the money becomes **available**.
5. A **Paystack Transfer** pays it out to the freelancer's MoMo wallet or bank account.

Refunds go back to the client through the Paystack Refund API. Paystack never knows about milestones: **our ledger is the source of truth for who is owed what**, and Paystack is the cash rail.

---

## 2. Paystack setup

### 2.1 Prototype (V1, test mode)
- [ ] Create a Paystack account (Ghana) and stay in **Test mode**.
- [ ] **Test webhook URL:** `https://<staging-domain>/api/webhooks/paystack`.
- [ ] **Test callback URL:** `https://<staging-domain>/pay/return`.
- [ ] Copy `pk_test_…` and `sk_test_…` into the Vercel env (see [02 §5.1](02-architecture.md)).
- [ ] Turn off **Transfer approvals → "Confirm transfers before sending"** (OTP), and set the **Transfer approval URL** to `https://<staging-domain>/api/paystack/transfer-approval`.
  - If the test dashboard doesn't expose these settings, test transfers still always succeed in test mode.

### 2.2 Go-live (outside V1 code; launch checklist L-01 to L-07)
| # | Item | Why |
|---|---|---|
| L-01 | Register the business with ORC and upgrade Paystack to a **Registered Business** (certificate, Form 3, TIN, corporate bank or merchant MoMo, director details, GPS address) | Starter businesses **cannot use Transfers** and are capped at GHS 30,000 in collections |
| L-02 | Email support@paystack.com to ask for **Manual Payouts** ("Settled to Balance") for Ghana | Otherwise collections auto-settle **T+1** to the settlement account, and transfers can't be funded |
| L-03 | Move to **Vercel Pro** | The Hobby plan forbids processing payments |
| L-04 | **Get written confirmation from Paystack** that GigWura's services-marketplace model (commission, then disbursement to freelancers) is acceptable. Describe it as a marketplace; never call it escrow. | Paystack lists "Escrow services" as ineligible |
| L-05 | Set the live webhook URL, live transfer approval URL and live callback URL. Disable transfer OTP. | Automation |
| L-06 | Get a Ghanaian legal opinion under Act 987 (Payment Systems and Services Act) | Research finding |
| L-07 | Make at least one transfer every 90 days. Normal activity covers this. | Paystack auto-settles the balance if there are no transfers for 90 days |

---

## 3. Fee maths

Every amount is an integer number of pesewas. Rates are basis points snapshotted onto the contract (`platform_fee_bps`, `processing_fee_bps`).

```ts
// packages/shared/src/fees.ts
export const bpsOf = (amount: number, bps: number): number => {
  // round half up, integer-only
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('amount must be non-negative integer pesewas');
  return Math.floor((amount * bps + 5_000) / 10_000);
};

export function fundingBreakdown(milestonePesewas: number, processingFeeBps: number) {
  const processingFee = bpsOf(milestonePesewas, processingFeeBps);
  return { milestone: milestonePesewas, processingFee, totalCharged: milestonePesewas + processingFee };
}

export function releaseBreakdown(milestonePesewas: number, platformFeeBps: number) {
  const platformFee = bpsOf(milestonePesewas, platformFeeBps);
  return { gross: milestonePesewas, platformFee, toFreelancer: milestonePesewas - platformFee };
}
```

| Example (defaults: 10% platform fee, 1.95% processing) | Pesewas | Shown to |
|---|---|---|
| Milestone price | 150 000 (GH₵ 1,500.00) | both |
| Payment processing (1.95%) | 2 925 (GH₵ 29.25) | client, at checkout |
| **Client pays** | **152 925 (GH₵ 1,529.25)** | client |
| GigWura fee (10%) | 15 000 (GH₵ 150.00) | freelancer: in the proposal preview, in the contract, and at release |
| **Freelancer receives** | **135 000 (GH₵ 1,350.00)** | freelancer |
| MoMo payout fee (GH₵ 1, absorbed by GigWura in V1) | 100 | nobody. This is an internal expense. |

- **Paystack's own collection fee** (`data.fees` on verify, roughly 1.95% of the total charged) is recorded as an expense. The client's processing fee is recorded as revenue. The two roughly cancel out.
- `processing_fee_bps` is configurable, so GigWura can choose to absorb the fee later.
- **Refunds:** the milestone amount is refunded. The processing fee is **not** refunded by default; the admin can choose to refund it in a dispute decision. The UI copy says so before payment.

---

## 4. Ledger

### 4.1 Accounts
| Account id | Kind | Meaning |
|---|---|---|
| `cash:paystack` | asset | Money GigWura holds in its Paystack balance |
| `refunds:payable` | liability | Refunds owed to clients but not yet processed by Paystack |
| `hold:{milestoneId}` | liability | Funds in SecurePay for one milestone |
| `wallet:{userId}:clearing` | liability | Released to the freelancer and still clearing |
| `wallet:{userId}:available` | liability | Can be withdrawn |
| `wallet:{userId}:in_transit` | liability | Payout started, not yet confirmed |
| `revenue:platform_fee` | revenue | GigWura's cut |
| `revenue:processing_fee` | revenue | The processing line paid by clients |
| `expense:paystack_collection_fees` | expense | Paystack `fees` on charges |
| `expense:transfer_fees` | expense | The GH₵ 1 or GH₵ 8 fee per payout |
| `suspense:unmatched` | liability | Money received that doesn't match a payment we expected (admin resolves) |

### 4.2 Journal entries
Each entry is one `ledger_transactions` row plus its `ledger_postings`. In the table, **Dr** means a debit and **Cr** means a credit. The idempotency key ensures an entry is applied at most once.

| Type | When | Postings | Idempotency key |
|---|---|---|---|
| **fund** | `charge.success` is verified for payment P (milestone M, amount A, processing fee F, Paystack fee K) | Dr `cash:paystack` (A+F−K) · Dr `expense:paystack_collection_fees` K · Cr `hold:M` A · Cr `revenue:processing_fee` F | `fund:{paymentId}` |
| **release** | M is approved. Fee = bpsOf(A, platformBps). | Dr `hold:M` A · Cr `wallet:F:clearing` (A−fee) · Cr `revenue:platform_fee` fee | `release:{milestoneId}` |
| **clear** | The clearing item reaches `available_at` | Dr `wallet:F:clearing` X · Cr `wallet:F:available` X | `clear:{clearingItemId}` |
| **payout_init** | The payout row is moved to processing | Dr `wallet:F:available` X · Cr `wallet:F:in_transit` X | `payout_init:{payoutId}:{attempt}` |
| **payout_success** | `transfer.success` | Dr `wallet:F:in_transit` X · Cr `cash:paystack` X · Dr `expense:transfer_fees` T · Cr `cash:paystack` T | `payout_success:{payoutId}` |
| **payout_fail** | `transfer.failed` or `transfer.reversed` | Dr `wallet:F:in_transit` X · Cr `wallet:F:available` X | `payout_fail:{payoutId}:{attempt}` |
| **refund_init** | A refund is accepted or decided for amount R from milestone M | Dr `hold:M` R · Cr `refunds:payable` R | `refund_init:{refundId}` |
| **refund_processed** | `refund.processed` | Dr `refunds:payable` R · Cr `cash:paystack` R | `refund_processed:{refundId}` |
| **refund_failed** | `refund.failed` (Paystack credits our balance back) | Dr `refunds:payable` R · Cr `hold:M` R (money is held again). The admin is alerted. | `refund_failed:{refundId}` |

> P3 adds property-based tests (fast-check). Random sequences of fund, release, clear, payout and refund events must keep total debits equal to total credits, keep every liability account at zero or above, and satisfy `cash:paystack = Σ liabilities + Σ revenue − Σ expenses`.

**Split decision example.** A dispute on milestone M (A = 100 000) is decided at 60% to the freelancer and 40% to the client. It produces one **release** on 60 000, with the fee applied to 60 000, plus one **refund_init** on 40 000. Both entries are written in one database transaction.

### 4.3 Invariants (checked by tests and the daily reconcile)
1. Every `ledger_transactions` row has total debits equal to total credits. This is enforced by a deferred constraint trigger.
2. Every `hold:*`, `wallet:*`, `refunds:payable` and `suspense:*` balance is zero or above.
3. For each released milestone, `hold:M` is 0.
4. For each funded milestone that is not yet released or refunded, `hold:M` = `milestones.amount_pesewas − refunded_pesewas`.
5. **Reconcile, daily at 02:00 GMT:**
   1. List the last 48 hours of Paystack transactions (`GET /transaction?from=…`) and transfers (`GET /transfer?from=…`).
   2. Match each one to a `payments` or `payouts` row by reference. Every successful Paystack transaction must have a matching `fund` entry, and every successful transfer a `payout_success` entry.
   3. Log mismatches to `safety_events` and show them on the admin payments-health page.
   4. Compare `GET /balance` to the `cash:paystack` balance. In test mode this is informational only.

---

## 5. Collection flow (funding a milestone)

```mermaid
sequenceDiagram
  participant C as Client (browser)
  participant S as GigWura server
  participant P as Paystack
  C->>S: fundMilestone(milestoneId)
  S->>S: lock milestone; assert awaiting_funding; create payments row (reference gw-ms-{id}-{n})
  S->>P: POST /transaction/initialize (amount=total, currency GHS, channels, reference, metadata)
  P-->>S: access_code
  S-->>C: access_code + breakdown
  C->>P: PaystackPop.resumeTransaction(access_code)
  P-->>C: MoMo prompt on phone / card form
  P->>S: webhook charge.success (signed)
  S->>P: GET /transaction/verify/:reference
  S->>S: applyChargeSuccess (tx): ledger fund, milestone funded, activity, receipt, outbox
  S-->>P: 200
  C->>S: (onSuccess) GET /api/securepay/status/:reference  -> "Confirming…" until funded
```

### 5.1 Initialize (server)
```ts
// packages/server/src/securepay/fundMilestone.ts (sketch)
export async function startFunding(db: Tx, userId: string, milestoneId: string) {
  const m = await lockMilestone(db, milestoneId);                 // SELECT ... FOR UPDATE
  const c = await getContract(db, m.contractId);
  if (c.clientId !== userId) throw new DomainError('FORBIDDEN');
  assertTransition(milestoneMachine, m.state, 'funding_pending');
  const { totalCharged, processingFee } = fundingBreakdown(m.amountPesewas, c.processingFeeBps);
  const attempt = (await countPayments(db, milestoneId)) + 1;
  const reference = `gw-ms-${milestoneId}-${attempt}`;              // allowed chars: alnum - . =
  const payment = await insertPayment(db, { milestoneId, contractId: c.id, clientId: c.clientId, freelancerId: c.freelancerId,
    amountPesewas: m.amountPesewas, processingFeePesewas: processingFee, totalPesewas: totalCharged, reference, attempt, status: 'initialized' });
  const email = await clientEmailOrSynthetic(db, userId);          // Paystack requires email; phone-only users get `{uid}@pay.gigwura.app`
  const init = await paystack.initialize({ email, amountPesewas: totalCharged, reference,
    callbackUrl: `${env.APP_BASE_URL}/pay/return?ref=${reference}`,
    metadata: { payment_id: payment.id, milestone_id: milestoneId, contract_id: c.id,
                custom_fields: [{ display_name: 'Contract', variable_name: 'contract', value: c.title }] } });
  await setMilestoneState(db, milestoneId, 'awaiting_funding', 'funding_pending', { paymentId: payment.id });
  await enqueueTask(db, 'verify_payment', payment.id, minutesFromNow(cfg.timers.funding_pending_verify_minutes));
  await addActivity(db, c.id, 'milestone_funding_started', userId, { milestoneId, reference });
  return { accessCode: init.access_code, reference, breakdown: { milestone: m.amountPesewas, processingFee, totalCharged } };
}
```
- `channels: ['mobile_money', 'card', 'bank_transfer']`.
- **Phone-only users:** Paystack needs an email address. Use a synthetic address `{uid}@pay.gigwura.app` and set `metadata.phone`. Mark this **[U]**: confirm Paystack accepts the synthetic domain in test mode.
- **Abandoned checkout:** if the client closes the popup, the milestone stays `funding_pending` until the `verify_payment` task (+5 min) finds the payment `abandoned` or `failed` and moves it back to `awaiting_funding`. The UI offers "Try again" immediately. That creates a new attempt and a new reference. The old reference is marked `abandoned` when it is verified.

### 5.2 Client (browser)
```ts
// apps/web/src/components/securepay/payWithPaystack.ts
import PaystackPop from '@paystack/inline-js'; // 2.28.x, add types/paystack-inline.d.ts (no bundled types)
export async function payMilestone(milestoneId: string, ui: { onConfirming(ref: string): void; onCancel(): void; onError(msg: string): void }) {
  const res = await fundMilestoneAction({ milestoneId });           // server action -> { accessCode, reference }
  if (!res.ok) return ui.onError(res.errorKey);
  new PaystackPop().resumeTransaction(res.accessCode, {
    onSuccess: ({ reference }) => ui.onConfirming(reference),      // UX only: poll status / realtime on milestone row
    onCancel: () => ui.onCancel(),
    onError: (e) => ui.onError(e.message),
  });
}
```
```ts
// apps/web/src/types/paystack-inline.d.ts
declare module '@paystack/inline-js' {
  type Callbacks = { onSuccess?: (t: { id: number; reference: string; message: string; status?: string }) => void;
                     onCancel?: () => void; onLoad?: (r: { id: number; accessCode: string; customer: unknown }) => void;
                     onError?: (e: { message: string }) => void };
  export default class PaystackPop { resumeTransaction(accessCode: string, callbacks?: Callbacks): unknown; newTransaction(opts: Record<string, unknown> & Callbacks): unknown; cancelTransaction(id: string | number): void }
}
```
- **MoMo UX:** Paystack's popup shows the prompt "Please complete authorization on your phone". The customer must approve **within 180 seconds**. While the popup is open, GigWura shows its own anti-scam note (copy key `securepay.momoPinWarning`), because the PIN is entered only on the customer's own phone.
- **Confirming state:** the client subscribes through Realtime to its `milestones` row (RLS allows participants to read it) and shows "Confirming your payment…" until the state becomes `funded`. If that takes more than 3 minutes, it shows "Still confirming. We'll notify you."

### 5.3 Webhook route
```ts
// apps/web/src/app/api/webhooks/paystack/route.ts
import crypto from 'node:crypto';
export const runtime = 'nodejs';
const PAYSTACK_IPS = new Set(['52.31.139.75', '52.49.173.169', '52.214.14.220']);

export async function POST(req: Request) {
  const raw = Buffer.from(await req.arrayBuffer());                      // raw bytes, never re-serialised JSON
  const sig = req.headers.get('x-paystack-signature') ?? '';
  const expected = crypto.createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(raw).digest('hex');
  const valid = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!valid) { await logSafety('webhook_signature_failed', { provider: 'paystack' }); return new Response('invalid', { status: 401 }); }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();  // Vercel sets this
  if (env.PAYSTACK_ENFORCE_IP === 'true' && ip && !PAYSTACK_IPS.has(ip)) return new Response('forbidden', { status: 403 });

  const event = JSON.parse(raw.toString('utf8')) as { event: string; data: any };
  const key = `${event.event}:${event.data?.reference ?? event.data?.transfer_code ?? event.data?.id}:${event.data?.status ?? ''}`;
  const fresh = await recordWebhook('paystack', key, event.event, sha256(raw));   // INSERT ... ON CONFLICT DO NOTHING
  if (!fresh) return new Response('ok');                                          // duplicate
  try {
    await handlePaystackEvent(event);   // fast, transactional; < 3 s
    await markWebhookProcessed('paystack', key);
    return new Response('ok');
  } catch (e) {
    await markWebhookFailed('paystack', key, e);
    return new Response('retry', { status: 500 });                              // Paystack retries (test: hourly x10; live: 3 min x4 then hourly 72h)
  }
}
```
If a retried webhook fails again, the dedupe row lets processing be **re-attempted**: rows with `status='failed'` are re-processed rather than skipped.

### 5.4 applyChargeSuccess (idempotent; called by the webhook and by the `verify_payment` task)
```ts
export async function applyChargeSuccess(reference: string) {
  const tx = await paystack.verify(reference);                       // never trust the webhook payload alone
  return db.transaction(async (t) => {
    const p = await lockPaymentByReference(t, reference);
    if (!p) return suspenseUnmatched(t, tx);                         // money with no payment row -> admin
    if (p.status === 'success') return;                              // already applied
    if (tx.status !== 'success') return markPaymentStatus(t, p, tx.status); // failed / abandoned -> milestone back to awaiting_funding
    if (tx.currency !== 'GHS' || tx.amount !== p.totalPesewas) return flagAmountMismatch(t, p, tx); // do not fund
    const m = await lockMilestone(t, p.milestoneId);
    await markPaymentSuccess(t, p, { transactionId: String(tx.id), channel: tx.channel, paidAt: tx.paid_at, feesPesewas: tx.fees });
    if (m.state !== 'funding_pending') {                             // e.g. milestone cancelled or already funded by another attempt
      return autoRefundOrphan(t, p, 'milestone_not_fundable');       // full refund of the payment + notify client
    }
    await postLedger(t, 'fund', `fund:${p.id}`, fundPostings(p, tx.fees));
    await setMilestoneState(t, m.id, 'funding_pending', 'funded', { fundedAt: now() });
    await bumpContractTotals(t, m.contractId, { funded: p.amountPesewas });
    await addActivity(t, m.contractId, 'milestone_funded', 'system', { milestoneId: m.id, amount: p.amountPesewas });
    await issueReceipt(t, 'payment', p);
    await notify(t, p.freelancerId, 'milestone_funded', { contractId: m.contractId });
    await notify(t, p.clientId, 'milestone_funded', { contractId: m.contractId }, { sms: true }); // "payment received"
  });
}
```

### 5.5 Events handled
| Event | Handler |
|---|---|
| `charge.success` | `applyChargeSuccess(data.reference)` |
| `transfer.success` | `applyTransferResult(data.reference, 'success')` |
| `transfer.failed`, `transfer.reversed` | `applyTransferResult(data.reference, 'failed' or 'reversed')`. Money returns to available, the user is notified, and an automatic retry is scheduled (§6). |
| `refund.processed` | `applyRefundResult(refund, 'processed')` |
| `refund.failed` | `applyRefundResult(refund, 'failed')`: reverse the ledger entry and alert the admin |
| `refund.pending`, `refund.processing`, `refund.needs-attention` | Update `refunds.status`. `needs-attention` alerts the admin, who can call `POST /refund/retry_with_customer_details/:id`. |
| `charge.dispute.*` | Create an admin alert. Chargebacks are handled manually in V1. |
| anything else | Store it and acknowledge with 200 |

---

## 6. Payouts

### 6.1 Payout methods
1. **Get the list of providers.** `GET /bank?currency=GHS&type=mobile_money` returns `MTN`, `VOD` (Telecel) and `ATL` (AT). `GET /bank?currency=GHS` returns the banks; **exclude "Bank of Ghana"**. Cache both for 24 hours.
   - **Note the code casing.** Recipient codes are **UPPERCASE** (`MTN`, `VOD`, `ATL`). Charge codes on `/charge` are lowercase, but V1 does not use the Charge API.
2. **Name check:**
   - Bank accounts: `GET /bank/resolve?account_number=&bank_code=`.
   - MoMo wallets: resolve is not documented **[U]**. In test mode, try resolve with a MoMo code first. If that fails, create the recipient and read `details.account_name` **[U]**.
   - Always show the resolved name to the user and ask them to confirm "Is this you?".
   - If the name doesn't match the Ghana Card `verified_name` (by the normalised-token match in 05 §6), the method is saved with `on_hold` payouts until an admin approves it.
3. **Create the recipient:** `POST /transferrecipient { type: 'mobile_money' | 'ghipss', name, account_number, bank_code, currency: 'GHS' }`. Store `recipient_code`, the masked number and the HMAC hash.
4. **Step-up check:** adding or changing a payout method needs a fresh phone OTP (Supabase `reauthenticate` or a phone OTP challenge) and sends a notification to the user's other channels.
5. **Unique per account:** one payout account (the hash) may belong to only one GigWura user. A duplicate is held for admin review and logged as a `duplicate_payout_method` safety event.

### 6.2 Run a payout (task `run_payout`)
```ts
export async function runPayout(payoutId: string) {
  return db.transaction(async (t) => {
    const po = await lockPayout(t, payoutId);
    if (po.status !== 'queued') return;
    const user = await getUser(t, po.userId);
    if (user.status !== 'active' || !(await isKycVerified(t, po.userId))) return holdPayout(t, po, 'kyc_or_status');
    const method = await getPayoutMethod(t, po.payoutMethodId);
    if (!method?.verifiedAt) return holdPayout(t, po, 'method_unverified');
    const limits = cfg.limits;
    if (po.amountPesewas < limits.transfer_min_pesewas) return holdPayout(t, po, 'below_minimum');  // GHS 10 default; accumulates
    // amounts above momo_single_payout_max are split into multiple payouts at creation time (createPayouts)
    const fee = method.type === 'mobile_money' ? 100 : 800;                                         // GHS 1 / GHS 8
    const bal = await paystack.balance();                                                          // GHS balance
    if (ghs(bal) < po.amountPesewas + fee) return deferPayout(t, po, minutesFromNow(60));           // not enough settled cash yet (Manual Payouts: credited next day)
    await postLedger(t, 'payout_init', `payout_init:${po.id}:${po.attempt}`, payoutInitPostings(po));
    await setPayoutStatus(t, po, 'processing', { transferFeePesewas: fee });
  }).then(async (ok) => {
    // outside the DB tx: call Paystack (approval URL will confirm against the 'processing' row)
    const po = await getPayout(payoutId);
    if (po.status !== 'processing') return;
    try {
      const tr = await paystack.transfer({ amountPesewas: po.amountPesewas, recipient: po.recipientCode,
        reference: po.reference /* gw-po-{uuid}, lowercase, 16-50 chars, REUSED on inconclusive retry */, reason: 'GigWura payout' });
      await saveTransferCode(po.id, tr.transfer_code, tr.status);  // success may come via webhook
      await enqueueTask('verify_payout', po.id, minutesFromNow(30));
    } catch (e) {
      if (isInconclusive(e)) await enqueueTask('run_payout_retry_same_ref', po.id, minutesFromNow(10));
      else await applyTransferResult(po.reference, 'failed', String(e));
    }
  });
}
```
- **Payout creation.** When a clearing item becomes available:
  - If `flags.auto_payout_enabled` is on and the user has a default verified method, `createPayouts(userId)` sweeps the user's whole `available` balance into one or more payouts.
  - The MoMo per-payout cap is `momo_single_payout_max_pesewas` (default GHS 3,000, matching the lowest MoMo KYC tier). Amounts above the cap are split into several payouts, and the user is told to switch to a bank account for large sums.
  - The bank per-payout cap is `transfer_max_pesewas` (GHS 50,000).
- **Manual payout.** The freelancer taps "Withdraw" on the wallet page, which calls `createPayouts` with an OTP step-up.
- **Retries.** A confirmed `failed` or `reversed` result triggers up to 3 automatic retries with a **new attempt reference**: 1 hour, then 6 hours, then 24 hours. After that the payout stays `failed` and the user is asked to check their payout method.
- **Transfer limits.** The sources disagree: GHS 10–50,000 versus GHS 1–100,000 **[U]**. Use the conservative range, configurable in `platform_config.limits`.

### 6.3 Transfer approval URL (defence in depth)
```ts
// apps/web/src/app/api/paystack/transfer-approval/route.ts
export async function POST(req: Request) {
  const raw = Buffer.from(await req.arrayBuffer());
  if (!validPaystackSignature(raw, req.headers.get('x-paystack-signature'))) return new Response('no', { status: 400 }); // [U] confirm approval requests are signed; if not, rely on IP allowlist + DB match
  const body = JSON.parse(raw.toString());
  const po = await findPayoutByReference(body.reference ?? body.data?.reference);
  const ok = po && po.status === 'processing' && po.amountPesewas === Number(body.amount ?? body.data?.amount) && po.recipientCode === (body.recipient?.recipient_code ?? body.data?.recipient?.recipient_code);
  return new Response(ok ? 'approved' : 'rejected', { status: ok ? 200 : 400 });  // must respond within a few seconds
}
```
The exact approval payload shape is **[U]**. Capture a real request in test mode and record it in this file.

---

## 7. Refunds

- **Refund requests:**
  - A client can request a refund on a `funded`, `submitted` or `revision_requested` milestone.
  - The request is full by default. Partial amounts must be at least GH₵ 10 and at most what remains in the hold.
- **If the freelancer accepts**, or an admin decides on a refund, the refund is applied:
  1. In one database transaction: insert a `refunds` row (`queued`), post the **refund_init** ledger entry, and set the milestone to `refunded` or `partially_refunded`.
  2. **After commit:** `POST /refund { transaction: payment.reference, amount: R, currency: 'GHS', merchant_note, customer_note }`, then set `refunds.status` from the response. Webhooks then finish the flow.
- **Paystack details:**
  - Refunds come **out of the Paystack balance**.
  - "Processed" can take up to 10 business days to reach the customer. MoMo refund timing is **[U]**.
  - Copy tells clients "Refunds can take up to 10 working days to reach you."
- **No auto-accept:** a refund request that gets no response escalates to an admin. It is never accepted automatically (D-002 and anti-pattern #7).

---

## 8. Scheduled tasks owned by payments

| Task type | Scheduled when | Does |
|---|---|---|
| `verify_payment` | funding starts (+5 min); retried at +15 and +60 | Calls `applyChargeSuccess`, or marks the payment abandoned or failed and returns the milestone to `awaiting_funding` |
| `auto_approve` | delivery submitted (+`auto_approve_days`) | **Handler is registered by L-CON (P5).** It calls `releaseMilestone(tx, id, 'auto')` if the milestone is still `submitted` |
| `remind_approval` | delivery submitted (day 3, day 4) | Notifies the client of the time left. Handler registered by L-CON (P5). |
| `clear_funds` | release (+`clearance_days`) | Posts **clear**, then `createPayouts` if auto payout is on |
| `run_payout` | payout created | §6.2 |
| `verify_payout` | +30 min after the transfer | `GET /transfer/verify/:reference`, applies the result if it is conclusive, otherwise reschedules (maximum 24 hours, then alerts the admin) |
| `open_cycle` | retainer `next_cycle_start_date` minus 3 days | Moves the next cycle to `awaiting_funding` and notifies the client. Handler registered by L-CON (P5). |
| `remind_funding` | +2 days after `awaiting_funding` | Nudges the client. Unfunded cycles past their start + 7 days pause the retainer. Handler registered by L-CON (P5). |

All tasks are idempotent, keyed by `dedupe_key = {type}:{refId}:{seq}`.

---

## 9. Paystack client wrapper

Thin typed `fetch`, with no SDK. The official `@paystack/paystack-sdk` lacks `currency` on charge and types `metadata` as a string.

```ts
// packages/server/src/paystack/client.ts
import 'server-only';
const BASE = 'https://api.paystack.co';
type PSResp<T> = { status: boolean; message: string; data: T; meta?: unknown };
export class PaystackError extends Error { constructor(public http: number, public body: unknown) { super((body as any)?.message ?? `Paystack ${http}`); } }

async function ps<T>(path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  const res = await fetch(BASE + path, {
    method: init.method ?? 'GET',
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as PSResp<T>;
  if (!res.ok || json.status !== true) throw new PaystackError(res.status, json);
  return json.data;
}

export const paystack = {
  initialize: (p: { email: string; amountPesewas: number; reference: string; callbackUrl?: string; metadata: Record<string, unknown> }) =>
    ps<{ authorization_url: string; access_code: string; reference: string }>('/transaction/initialize', { method: 'POST',
      body: { email: p.email, amount: String(p.amountPesewas), currency: 'GHS', reference: p.reference, callback_url: p.callbackUrl,
              channels: ['mobile_money', 'card', 'bank_transfer'], metadata: JSON.stringify(p.metadata) } }),
  verify: (reference: string) =>
    ps<{ id: number; status: 'success' | 'failed' | 'abandoned' | 'ongoing' | 'pending' | 'reversed'; amount: number; currency: string; channel: string;
         fees: number; metadata: unknown; gateway_response: string; paid_at: string | null }>(`/transaction/verify/${encodeURIComponent(reference)}`),
  listTransactions: (fromISO: string, page = 1) => ps<any[]>(`/transaction?from=${fromISO}&perPage=100&page=${page}`),
  listBanks: (type?: 'mobile_money') => ps<Array<{ name: string; code: string; slug: string; type: string; active: boolean }>>(`/bank?currency=GHS${type ? `&type=${type}` : ''}`),
  resolveAccount: (accountNumber: string, bankCode: string) =>
    ps<{ account_number: string; account_name: string }>(`/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`),
  createRecipient: (p: { type: 'mobile_money' | 'ghipss'; name: string; account_number: string; bank_code: string }) =>
    ps<{ recipient_code: string; details: { account_name: string | null; bank_name: string } }>('/transferrecipient', { method: 'POST', body: { ...p, currency: 'GHS' } }),
  balance: () => ps<Array<{ currency: string; balance: number }>>('/balance'),
  transfer: (p: { amountPesewas: number; recipient: string; reference: string; reason: string }) =>
    ps<{ transfer_code: string; status: 'pending' | 'otp' | 'success' | 'failed' | 'received'; reference: string }>('/transfer', { method: 'POST',
      body: { source: 'balance', currency: 'GHS', amount: p.amountPesewas, recipient: p.recipient, reference: p.reference, reason: p.reason } }),  // currency defaults to NGN if omitted!
  verifyTransfer: (reference: string) => ps<{ status: string; amount: number; reference: string }>(`/transfer/verify/${encodeURIComponent(reference)}`),
  listTransfers: (fromISO: string, page = 1) => ps<any[]>(`/transfer?from=${fromISO}&perPage=100&page=${page}`),
  refund: (p: { transaction: string; amountPesewas?: number; merchantNote?: string; customerNote?: string }) =>
    ps<{ id: number; status: string }>('/refund', { method: 'POST', body: { transaction: p.transaction, amount: p.amountPesewas, currency: 'GHS', merchant_note: p.merchantNote, customer_note: p.customerNote } }),
};
```

---

## 10. Test mode and mocks

| Need | Value |
|---|---|
| Ghana MoMo test number | **055 123 4987**, network **MTN**, no PIN or OTP. This is the only Ghana test number published, with no Telecel or AT equivalents. |
| Success card | `4084 0840 8408 4081`, CVV 408, any future expiry |
| PIN + OTP card | `5060 6666 6666 6666 666`, CVV 123, PIN 1234, OTP 123456 |
| Declined card | `4084 0800 0000 5408`, CVV 001 |
| Insufficient funds | `4084 0800 0067 0037`, CVV 787 |
| Refund: failed / needs attention | `4084 0800 0067 1803` (CVV 180) / `4084 0800 0067 1902` (CVV 190) |
| Transfers | **Always succeed in test mode.** Simulate failures with the mock server. |
| Webhooks in local dev | `pnpm webhook:sim charge.success --ref gw-ms-…` signs the payload with the test secret and posts it to localhost. Alternatively use `cloudflared tunnel` and point the test webhook URL at it. |
| CI | `e2e/mocks/paystack.ts` is an HTTP mock of the endpoints in §9, set with `PAYSTACK_BASE_URL`. Scenarios include success, failed, abandoned, amount mismatch, transfer failed or reversed, refund failed, and an inconclusive timeout. |

---

## 11. Edge cases (each has a test in P3)

1. A duplicate `charge.success` webhook is deduplicated. The ledger entry is applied once.
2. The webhook arrives before the client's `onSuccess`. The UI is already funded through Realtime.
3. `onSuccess` fires but no webhook arrives. The `verify_payment` task funds the milestone at +5 minutes.
4. An amount or currency mismatch: no funding happens, the admin is alerted and the payment is flagged.
5. A payment succeeds for a milestone that is no longer `funding_pending` (cancelled, or already funded by another attempt): the payment is auto-refunded in full and the client is notified.
6. Two attempts both succeed (the client paid twice): the first funds the milestone and the second is auto-refunded.
7. A payout is created but there isn't enough Paystack balance (the T+1 credit hasn't arrived): it is deferred hourly, and after 48 hours the admin is alerted.
8. `transfer.reversed` after a success (rare): the payout is reversed, funds go back to available, the user is notified and an admin review starts.
9. The refund fails: the ledger entry is reversed, the money stays in the hold and the admin is alerted.
10. A freelancer is suspended with an available balance: payouts are put `on_hold`, and the admin can release them after review (journey J8).
11. A MoMo payout above the wallet tier limit is split into several payouts. Each one is ≤ the cap.
12. The webhook signature is invalid: 401 and a `safety_events` row.
13. Paystack is down during initialize: the user sees a friendly retry error, and no payment row is left behind in `initialized` (it is rolled back).
14. Clock skew or cron overlap: `FOR UPDATE SKIP LOCKED` together with idempotency keys prevents double processing.
