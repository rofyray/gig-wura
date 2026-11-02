# 01 · Product Requirements: GigWura V1 (MVP / Prototype)

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> Source research: [../GigWura-Feature-Research.md](../GigWura-Feature-Research.md). Feature IDs (e.g. `PAY-02`) refer to that catalogue.

---

## 1. Product summary

GigWura is a Ghana-first freelance marketplace. Online businesses use it to hire verified Ghanaian freelancers for **accounting and finance**, **digital marketing** and **admin / virtual assistance** work. Payments are made in cedis with mobile money, and every payment is protected by **SecurePay**.

- **Brand line:** Your skills. Your work. Your rules.
- **Sub-line:** Find freelance talent. Get hired.

### 1.1 What V1 is

V1 is an **MVP and working prototype**. It runs on Paystack **test mode** and Smile ID **sandbox** until the business is registered and Paystack approves it for live payments. V1 has to prove three things end to end, with real users on real devices:

1. A Ghanaian business can find a verified freelancer, pay into SecurePay with MoMo, receive the work and release payment.
2. A freelancer can get approved, get verified, get hired, deliver, and get paid out to MoMo quickly.
3. A monthly retainer (for example, monthly bookkeeping) can run for several cycles without manual work from the GigWura team.

### 1.2 What V1 is not

- **No withholding tax engine.** The client is responsible for any WHT. V1 records the client's entity type for later use and nothing more. See decision D-003.
- **No hourly contracts, agencies, teams, subscriptions, ads, AI features or native apps.** These are listed in [future/](future/).
- **No USD, no diaspora flows, no contests.**

---

## 2. Decisions log

Decisions are binding for V1 unless the user changes them. New decisions are appended here by the lead agent.

| ID | Decision | Rationale | Date |
|---|---|---|---|
| D-001 | **SecurePay runs on Paystack (Ghana).** Clients pay with MTN MoMo, Telecel Cash, AT Money, cards or bank. Funds are collected into the GigWura Paystack balance, recorded in an internal ledger, and paid out to freelancers with Paystack Transfers when the client releases them. | Paystack covers all three MoMo networks and has the cheapest MoMo payouts. User decision. | 2026-11-01 |
| D-002 | **Fee model: one platform fee, a percentage of each payment.** The default is 10% of the milestone amount, deducted from the freelancer's payout. The client pays a separate "payment processing" line that passes through the Paystack cost (default 1.95%). Both rates are admin-configurable and stored with each transaction, so later changes never alter past maths. | The user asked for a simple percentage cut. Fee transparency (research finding #2). | 2026-11-01 |
| D-003 | **The client withholds tax, not GigWura.** GigWura only takes its fee. V1 records the client's entity type (individual, sole proprietor, company, NGO, government) and shows a neutral note on company invoices. No WHT is calculated in V1. | User decision. A tax opinion follows later. | 2026-11-01 |
| D-004 | **Identity verification uses Smile ID Biometric KYC with `id_type: GHANA_CARD`.** It matches a selfie, with a liveness check, against the NIA photo. V1 is built on Smile ID's **free sandbox** and a `mock` driver. **No provider offers free live Ghana Card checks.** Live checks are paid per check from a prepaid wallet, and GigWura absorbs the cost (D-009). | Smile ID is the only provider with a documented selfie-to-NIA-photo match, which is what L.I. 2523 needs. Dojah and QoreID only look up the card number. Didit uses OCR on a photo of the card, which is non-compliant. Youverify has no Ghana Card product. See [05](05-identity-verification.md). | 2026-11-01 |
| D-005 | **Hosting: Vercel (Hobby during the test-mode prototype, then Pro before live payments). Backend: Supabase (Free): Postgres, Auth, Storage, Realtime and Cron.** | User decision, made after comparing it with Firebase. Postgres suits the ledger, the relational data and search. Phone OTP goes through a local SMS gateway via the Send SMS Hook. Costs $0 with no card. See [02](02-architecture.md). | 2026-11-01 |
| D-014 | **Paystack money model:** collect into GigWura's Paystack **balance** and pay freelancers with the **Transfers API**. Before going live: (1) register the business, because Starter accounts can't make transfers; (2) ask Paystack to switch on **Manual Payouts** so the balance isn't auto-settled; (3) get **written confirmation** from Paystack that the marketplace model is acceptable. Paystack lists "escrow services" as ineligible, so the product and Paystack forms never use the word "escrow". (4) Use the **transfer approval URL** instead of OTP. | Paystack research 2026-11-01 ([04](04-securepay-payments.md)). | 2026-11-01 |
| D-015 | **Next.js 16.4.x on Node 24 LTS**, Tailwind 4, React 19. | Native on Vercel. | 2026-11-01 |
| D-016 | **Regions:** Supabase eu-west-2 (London) and Vercel `lhr1`, both to be confirmed by a latency test from Accra in P0. | Lowest available latency to Ghana. | 2026-11-01 |
| D-017 | **Product language:** "SecurePay" and "payment protection" are used. "Escrow" is **never** used in UI, marketing or Paystack forms. | D-014 and the Act 987 caution in the research. | 2026-11-01 |
| D-018 | **Scheduling runs on Supabase Cron (`pg_cron` + `pg_net`)**, calling `/api/cron/sweeper` every 5 minutes and `/api/cron/reconcile` daily. If P0 finds `pg_cron` is unavailable on the Free plan, a GitHub Actions schedule calls the same routes. P0 records which one is in use. | Vercel Hobby cron runs at most once a day. | 2026-11-01 |
| D-019 | **Receipt numbers come from a Postgres sequence** (`GW-YYYY-NNNNNN`). They are unique but **may skip a number** when a transaction rolls back. That is acceptable for V1 receipts, which are not tax invoices. | Simplicity. Gapless numbering is only needed for E-VAT invoices, which come in V2. | 2026-11-01 |
| D-020 | **Job posts from clients with a verified phone and payment method go live straight away after automatic checks**, and are reviewed afterwards in the moderation queue. Jobs from other clients wait for manual approval. | Speed to first proposal, without dropping moderation. | 2026-11-01 |
| D-021 | **Design direction E:** Chat Desk structure, matte Ghana colour bands (charcoal `#23211E` for accounting, brick red `#A63D32` for marketing, ochre gold `#C49A3A` for admin and VA), **green `#2F6B4F` only for money and approvals**, and double-bordered **stamps** for money states. Warm paper ground `#F1EEE7`, Figtree font. Spec: [06](06-design-system.md). | Chosen by the user from four explored directions (A to D). | 2026-11-01 |
| D-022 | **Component kit: BoardUI Starter (free tier) on React Aria**, restyled with GigWura tokens, instead of bare Radix. **Phosphor icons** (Regular weight). 21st.dev is used for reference only. Third-party components need a licence check recorded in `docs/design/third-party.md`. | Same stack as ours (React 19, Tailwind 4), accessible, free for unlimited projects. | 2026-11-01 |
| D-006 | **GHS only.** All amounts are stored as integer **pesewas** (1 GHS = 100 pesewas). The UI shows `GH₵ 1,250.00`. | Regulation, simplicity and money integrity. | 2026-11-01 |
| D-007 | **No pay-to-apply.** Proposals are free. Each freelancer has a monthly allowance (default 30), and each job closes to new proposals at a cap (default 25). | Anti-pattern #1 in the research. | 2026-11-01 |
| D-008 | **Freelancers are hand-approved** by the GigWura team before their profile and services go live. The target is a decision within 48 hours. | Trust (research finding #7). | 2026-11-01 |
| D-009 | **Verification is free for users.** GigWura pays the provider cost. | Anti-pattern #8 in the research. | 2026-11-01 |
| D-010 | **Concierge matching is manual in V1.** Clients use a "Tell us what you need" request form or WhatsApp. The ops team shortlists freelancers in the admin console and sends invites. | Cheapest way to make matching work at low liquidity. | 2026-11-01 |
| D-011 | **Mobile-first PWA, built Android-first.** There is no native app in V1. | About 80% of users in Ghana are on Android. Data costs are high. | 2026-11-01 |
| D-012 | **Copy is written with the curate-with-taste skill.** All user-facing strings live in [07-copy-deck.md](07-copy-deck.md) and the i18n message file. Developers never invent strings inline. | User decision. Consistent voice. | 2026-11-01 |
| D-013 | **Design comes before UI build.** Backend and foundation work can run before the design direction is approved. Screen work waits for the design system. See the Design Gate in [00-DRIVER.md](00-DRIVER.md). | The user is moving to design next. | 2026-11-01 |

---

## 3. Users and personas

All personas are composites used for design and test scenarios. Each persona maps to a seeded test account (see [08-testing-qa.md](08-testing-qa.md)).

| Persona | Role | Context | What they need from V1 |
|---|---|---|---|
| **Adjoa, shop owner** | Client, individual | Sells clothing on Instagram and WhatsApp in Accra. Has no accountant. Pays for everything with MTN MoMo. | Find someone to handle Instagram and keep simple monthly books. Pay safely, a part at a time. |
| **Kojo, operations lead** | Client, company | Registered SME in Kumasi with 12 staff. Needs a VAT/E-VAT setup and a VA for orders. | Verified, credentialed freelancers. Invoices that work for his own books. |
| **Efua, chartered accountant** | Freelancer | ICAG member. Takes bookkeeping clients on evenings and weekends. | A credential badge that sets her apart. Monthly retainers that bill themselves. Fast MoMo payouts. |
| **Yaw, social media manager** | Freelancer | Self-taught and Google-certified. Manages three small brands. | Package-based selling. A portfolio that looks professional. No bidding wars. |
| **Akosua, virtual assistant** | Freelancer | Speaks Twi, Ga and English. Handles WhatsApp orders for shops. | To be found by clients who need a local-language speaker. Steady monthly work. |
| **Ops admin** | GigWura team | Reviews applications, verifies credentials, mediates disputes and runs concierge requests. | One console to do all of this quickly and safely, with an audit trail. |

---

## 4. V1 scope

### 4.1 In scope

This list mirrors the V1 rows of the feature catalogue. The phase files hold the implementation detail.

| Area | Feature IDs | Phase file |
|---|---|---|
| Foundation (repo, CI, design tokens slot, shared domain package) | n/a | [V1-P0](phases/V1-P0-foundation.md) |
| Accounts and onboarding | ACC-01 to ACC-08 | [V1-P1](phases/V1-P1-auth-onboarding-profiles.md) |
| Freelancer profiles | PRO-01 to PRO-08 | [V1-P1](phases/V1-P1-auth-onboarding-profiles.md) |
| Identity verification and credential badges | VER-01 to VER-05 | [V1-P2](phases/V1-P2-identity-verification.md) |
| SecurePay, wallet, payouts, receipts | PAY-01 to PAY-10 | [V1-P3](phases/V1-P3-payments-securepay.md) |
| Services catalogue | SRV-01 to SRV-07 | [V1-P4](phases/V1-P4-marketplace.md) |
| Jobs and proposals | JOB-01 to JOB-08, PRP-01 to PRP-06 | [V1-P4](phases/V1-P4-marketplace.md) |
| Discovery, search and concierge | DIS-01 to DIS-05 | [V1-P4](phases/V1-P4-marketplace.md) |
| Contracts, milestones, retainers | CON-01 to CON-07 | [V1-P5](phases/V1-P5-contracts-workroom-messaging.md) |
| Workroom and messaging | WRK-01, WRK-02, MSG-01 to MSG-04 | [V1-P5](phases/V1-P5-contracts-workroom-messaging.md) |
| Reviews | REP-01 to REP-05 | [V1-P6](phases/V1-P6-trust-reviews-disputes.md) |
| Cancellations, refunds, disputes | DSP-01 to DSP-05 | [V1-P6](phases/V1-P6-trust-reviews-disputes.md) |
| Trust and safety | TNS-01 to TNS-07 | [V1-P6](phases/V1-P6-trust-reviews-disputes.md) |
| Admin console | ADM-01 to ADM-09 | [V1-P7](phases/V1-P7-admin-console.md) |
| Dashboards, compliance basics, launch | BIZ-01, CLT-01, TAX-01 to TAX-03, PLT-01 to PLT-04, GRO-01 | [V1-P8](phases/V1-P8-hardening-launch.md) |

### 4.2 Out of scope for V1

These are tracked in [future/](future/). Anything marked V1.5, V2 or V3+ in the feature catalogue is out of scope. Highlights:

- AI writers and matching.
- WhatsApp Business API notifications. V1 ships a **WhatsApp support link** only.
- Saved searches.
- GigWura Score.
- Hourly contracts.
- Agencies and teams.
- Business toolkit (off-platform invoices, payment links).
- WHT engine and VAT/E-VAT.
- Elite tier.
- Pro subscription.
- Native apps.
- Diaspora and USD.

---

## 5. Core user journeys (V1 acceptance)

Each journey is an end-to-end test in [08-testing-qa.md](08-testing-qa.md). A phase is closed only when the journeys it touches pass.

**J1. A freelancer joins and goes live**
1. The freelancer signs up with a phone number (OTP) and chooses "I want to work".
2. They complete their profile: photo, headline, bio, region, languages, skills, tools, rates and portfolio.
3. They verify their Ghana Card (PIN plus selfie liveness) and add an optional ICAG or ACCA number.
4. They submit the application. An admin approves it.
5. The profile becomes public and the freelancer publishes a 3-tier service.

**J2. A client buys a package with SecurePay**
1. The client signs up and chooses "I want to hire".
2. They browse and filter, then open a service and pick a tier.
3. They answer the requirements form and pay with MoMo through Paystack (test mode). The order starts.
4. The freelancer delivers. The client approves, or the delivery auto-approves after 5 days.
5. Funds move to the freelancer's Clearing balance, then to Available after the clearance period. The automatic payout reaches MoMo.
6. Both parties leave double-blind reviews.

**J3. A client posts a job and hires**
1. The client posts a milestone job from a template.
2. Freelancers send free proposals.
3. The client shortlists, chats and sends an offer.
4. The offer is accepted. Milestone 1 (50%) is funded, delivered and approved. Milestone 2 is then funded, delivered and approved.
5. The contract completes and reviews are exchanged.

**J4. A monthly retainer runs**
1. The client buys a monthly package, or agrees a retainer offer.
2. Cycle 1 is funded and delivered.
3. The system opens cycle 2 on its renewal date and asks the client to fund it. Cycle 2 runs.
4. The client pauses the retainer, then cancels it with notice. No further cycles open.

**J5. A refund and dispute**
1. The client requests a partial refund on a delivered milestone.
2. The freelancer declines. The client escalates.
3. An admin reviews the Workroom evidence and decides on a 60/40 split.
4. The ledger, the refund and the payout all reconcile. Both parties receive the written outcome.

**J6. Concierge**
1. The client submits "Tell us what you need".
2. An admin shortlists 3 freelancers in the console, and the client receives invites.
3. The client hires one of them, which continues as in J3.

**J7. Off-platform attempt blocked**
1. Before any contract exists, the freelancer types a phone number in chat.
2. The number is masked and a warning is shown.
3. The event is logged for admin review.

**J8. Account suspension**
1. An admin suspends a freelancer with a stated reason.
2. The freelancer sees the reason and the appeal contact.
3. Any funds already earned can still be paid out after admin review.

---

## 6. Functional requirements by area (summary)

The phase files hold full detail and acceptance criteria. This section is the one-page view.

### 6.1 Accounts (P1)
- Sign up with phone OTP, email and password, or Google.
- One account can act in a client mode and a freelancer mode, and can switch between them. Each mode has its own onboarding.
- Two-factor (OTP) confirmation for payout method changes and for manual payouts.
- Clients record their entity type (D-003).
- Freelancers go through an application state machine: `draft → submitted → approved | changes_requested | rejected`. Re-applying is allowed after `changes_requested`.

### 6.2 Verification (P2)
- Ghana Card verification uses the provider's biometric flow (PIN plus selfie liveness). **No card image is ever stored.**
- Only the verification result, a provider reference, the verified name, a masked PIN (`GHA-XXXXXXXX1-2`) and a timestamp are stored.
- Freelancers must be verified before their first payout, and must have submitted verification before approval.
- ICAG and ACCA credential numbers are captured and verified manually by an admin, then shown as badges.
- Restricted subcategories (statutory audit) require an ICAG practising licence badge.

### 6.3 SecurePay and payouts (P3)
- Funding a milestone or a retainer cycle uses Paystack checkout with MoMo, card or bank.
- A server-side, double-entry ledger tracks money in pesewas.
- Balances: `in_securepay` (held), `clearing` (released, waiting for clearance), `available`, `paid_out`.
- Release happens on client approval, or automatically 5 days after delivery (configurable). The clearance period defaults to 3 days.
- Freelancers add a MoMo or bank payout method. The account name is checked through Paystack resolve.
- Payouts are automatic when funds become available. Manual payout is also offered. MoMo payouts above the wallet-tier limit are warned or split.
- Refunds go back through Paystack (full or partial).
- Every collection and payout generates a receipt.
- Every fee is shown as a single line.

### 6.4 Marketplace (P4)
- **Services:** up to 3 tiers, one-off or monthly, a requirements form, gallery, delivery days and revisions. Services pass moderation before going live.
- **Jobs:** templates, budget (fixed, range or monthly), contract type, visibility (public or invite-only), invites, location and language preference, moderation, and a proposal cap.
- **Proposals:** free within the allowance. Each shows a fee preview. Clients can shortlist, decline with a reason or message the freelancer. Freelancers can edit or withdraw.
- **Discovery:** category pages, keyword search, filters (category, price, delivery, rating, verified, credential, language, region, availability), transparent sorting and a public "How ranking works" page.
- **Concierge:** a request form and WhatsApp link, plus an admin pipeline.

### 6.5 Contracts and Workroom (P5)
- **Contract flow:** offer, then accept, then contract. Contracts come from a service order or from an accepted job proposal.
- **Contract types:** one-off with milestones (default 50/50), or monthly retainer (auto-renewing cycles, pause, cancel with notice).
- **Delivery:** submit a delivery, then the client approves or requests a revision (counted). Auto-approval happens after 5 days, with reminders on day 3 and day 4.
- **Ending a contract:** either party can end it, with a reason.
- **Activity log:** every event on the contract is recorded.
- **Workroom:** messages, files, milestones and payments, deliveries, and the activity log.
- **Messaging:** realtime chat before and during contracts, with attachments, read state and unread counts.
- **Notifications:** in-app, email, and SMS for money events and OTP.
- **Support:** a WhatsApp support link.

### 6.6 Trust (P6)
- **Reviews:** two-way, from paid contracts only. They are double-blind, published when both sides submit or 14 days pass. Ratings cover 4 dimensions plus text, with one reply and reporting.
- **Cancellations and refunds:** cancellation and refund requests need a reason and a response. If one side does not respond within 3 days, the case goes to admin review. Nothing is auto-accepted against the freelancer.
- **Disputes:** human mediation with a 7-day decision target. Funds are frozen during the dispute and split according to the decision.
- **Off-platform detection:** phone, email, MoMo and WhatsApp-link detection in pre-contract chat, with masking, a warning and a log entry.
- **Reports and blocks:** users can report and block. Reports go to an admin queue.
- **Safety and conduct:** anti-scam banners in payment flows, published community guidelines, and suspension with a stated reason and a path for releasing funds.

### 6.7 Admin (P7)
- User management.
- Queues for applications, verification, moderation, reports and disputes.
- Payments operations: holds, releases, payouts, retries and reconciliation.
- The concierge pipeline.
- Taxonomy and configuration: fees, timers, caps and allowances.
- An audit log of every admin action.

### 6.8 Hardening (P8)
- Client and freelancer dashboards, plus a basic earnings dashboard.
- Terms, privacy policy, refund policy and community guidelines pages.
- A DPC registration checklist.
- Performance budgets.
- Accessibility pass.
- Full E2E regression.
- Seed data.
- Launch checklist.

---

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| **Performance** | On a mid-range Android phone over a "Fast 3G" throttle: LCP ≤ 2.5 s on landing, search and service pages. Route JS ≤ 180 KB gzipped. Images in AVIF/WebP, responsive, lazy-loaded. Uploads compressed on the client before upload (target ≤ 500 KB per image). |
| **Data-light** | Data-saver mode (honours `Save-Data`, defers media). No autoplaying video. Skeleton states instead of spinners. |
| **Accessibility** | WCAG 2.2 AA for contrast, focus and labels. Tap targets ≥ 44 px. Works at 320 px width with no horizontal scroll. |
| **Money integrity** | Integer pesewas only. Double-entry ledger. Every Paystack call is idempotent through deterministic references. Webhooks are verified (HMAC SHA512) and deduplicated by event id. Only server code mutates money state. Daily reconciliation job against Paystack. |
| **Security** | Postgres RLS and Storage policies deny by default. Clients cannot write status, amount or role fields. Admin actions require a custom claim. Secrets live only in server env. OWASP ASVS L1 checklist. Rate limits on OTP, proposals and messages. |
| **Privacy** | No Ghana Card images are stored. Minimal personal data. Consent screen before verification. Data export and deletion request (ACC-08). Act 843-ready privacy policy. |
| **Reliability** | Scheduled jobs (auto-approve, auto-release, clearance, retainer renewal, reconciliation) are idempotent and safe to re-run. Payment provider outage leads to a clear "try again" state, never a lost payment. |
| **Observability** | Structured logs with request ids. Error tracking (free tier). An admin "payments health" view. |
| **Localisation** | English UI. All strings sit in a message catalogue, so a Twi or other locale can be added later without code changes. Currency and dates use the `en-GH` locale, with a GMT (Africa/Accra) display. |
| **Browser support** | Chrome Android (last 2 versions), Samsung Internet, Opera Mini (basic read-only), Safari iOS 16+, and desktop evergreen browsers. |

---

## 8. Success metrics for the prototype run

These are measured from admin analytics (V1.5) or simple SQL queries (V1).

- **Golden paths:** journeys J1 to J8 pass end to end on a real Android device in Paystack test mode.
- **Payment timing:** median time from delivery approval to payout initiation is under 5 minutes once funds are available.
- **Pilot volume:** 20 pilot freelancers approved across the 3 categories, 10 pilot clients, and at least 15 test-money contracts completed.
- **Ledger integrity:** zero ledger imbalance on the reconciliation job across the pilot.
- **Support load:** fewer than 10% of contracts need admin help, disputes excluded.

---

## 9. Glossary

| Term | Meaning |
|---|---|
| **SecurePay** | GigWura's payment protection. Money is collected upfront per milestone or cycle, held, and released to the freelancer on approval. |
| **Milestone** | A funded chunk of a one-off contract. |
| **Cycle** | One month of a retainer contract. It behaves like a milestone that recurs. |
| **Order** | A contract created by buying a service package. Internally it is just a contract with `source: 'service'`. |
| **Workroom** | The per-contract space holding messages, files, deliveries, payments and the activity log. |
| **Clearing** | Released funds waiting out the clearance period before they become available. |
| **Concierge** | A manual, team-curated shortlist of freelancers for a client's request. |
| **Pesewas** | The minor unit. All amounts are stored as integers in pesewas. |
| **Ops** | GigWura admin staff using the admin console. |
