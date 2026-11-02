# V2 · Growth (backlog)

> ⛔ **NOT V1. Do not build any of this while V1 is open.**
> These items are **unscoped**. Each one gets a phase file and tasks when V2 is opened. Feature IDs refer to [../../GigWura-Feature-Research.md §6](../../GigWura-Feature-Research.md#6-master-feature-catalogue).

## Entry criteria
- [ ] V1 is closed, and V1.5 is closed or explicitly paused by the user.
- [ ] **Liquidity is proven.** Clients and freelancers are completing real contracts, against targets the user agrees at the V1.5 review.
- [ ] The business has gone live: launch items L-01 to L-11 are done ([V1-P8](../phases/V1-P8-hardening-launch.md)).
- [ ] The tax adviser's opinion on WHT and VAT has been received. It decides the scope of the tax engine below.
- [ ] The user approves the V2 scope.

---

## Accounts and teams
- [ ] **V2-T01 · ACC-10 Agency and company accounts** (unscoped).
  - **What it is:** one agency profile with team members, roles (owner, manager, finance) and a shared earnings view.
  - **Depends on V1:** users, freelancer profiles and the ledger. Wallets must be able to belong to an agency.
  - **Open question:** whether payouts go to the agency or to individual members.
- [ ] **V2-T02 · ACC-11 / CLT-05 Client team accounts** (unscoped).
  - **What it is:** admin, billing manager and member roles, shared payment methods, and approval before spending.
  - **Depends on V1:** RLS, which needs organisation-level policies.
- [ ] **V2-T03 · ACC-12 / PAY-15 Diaspora and international clients** (unscoped).
  - **What it is:** clients with non-Ghanaian phone numbers paying by international card, with prices in GHS and a USD reference.
  - **Open question:** whether Ghana's FX rules restrict showing USD prices.

## Verification and quality tiers
- [ ] **V2-T04 · VER-10 Skills assessments** (unscoped). Short timed tests per category, such as bookkeeping basics, Ghana VAT and E-VAT, and Meta ads.
- [ ] **V2-T05 · VER-11 GigWura Elite, a vetted tier** (unscoped).
  - **What it is:** a staged screening (communication, domain test, live interview, then a **paid** test project) that earns an Elite badge and priority matching.
  - **Depends on V1:** credential badges.
  - **Open question:** the tier name, so it isn't confused with a "Pro" subscription.
- [ ] **V2-T06 · VER-12 Periodic re-verification and expiry reminders** (unscoped). V1 already handles credential expiry. This item extends it to refreshing KYC.

## Profiles and services
- [ ] **V2-T07 · PRO-13 Intro video** (unscoped). Watch the storage and egress limits.
- [ ] **V2-T08 · PRO-14 Hide earnings** (unscoped).
- [ ] **V2-T09 · SRV-11 Paid consultations** (unscoped). Bookable 30 or 60 minute calls with a written summary as the deliverable.

## Jobs, discovery and proposals
- [ ] **V2-T10 · JOB-12 Urgent or featured job upgrade** (unscoped). A paid boost, and new revenue.
- [ ] **V2-T11 · JOB-13 / CON-14 Confidential jobs and NDAs** (unscoped). Custom NDA uploads and briefs hidden until the NDA is signed.
- [ ] **V2-T12 · DIS-12 / AI-03 AI matching and shortlists** (unscoped).
  - **What it is:** AI ranks and invites freelancers and explains each match. It has to work for small budgets.
  - **Depends on V1:** search and the concierge pipeline.
- [ ] **V2-T13 · DIS-13 Hide a listing** (unscoped).
- [ ] **V2-T14 · PRP-06b Voice or video interview** (unscoped).
- [ ] **V2-T15 · PRP-09 / AI-04 AI proposal assistant** (unscoped). Needs limits to stop it producing spam.
- [ ] **V2-T16 · PRP-10 Bid insights** (unscoped). Shows the range of other proposals' prices.
- [ ] **V2-T17 · PRP-11 Refund proposal credits on ghost jobs** (unscoped). Only applies if proposal credits are ever introduced.

## Contracts and Workroom
- [ ] **V2-T18 · CON-12 Hourly contracts** (unscoped).
  - **What it is:** a weekly hour cap, timesheets (manual entry plus a simple timer, **no screenshots**), client approval and automatic weekly invoices.
  - **Depends on V1:** milestones. Weekly billing cycles are a new kind of milestone.
- [ ] **V2-T19 · CON-13 Task-based or per-unit pricing** (unscoped).
- [ ] **V2-T20 · CON-15 / GRO-05 Direct contracts and bring-your-own-client** (unscoped). Freelancers bring off-platform clients onto GigWura at a lower fee.
- [ ] **V2-T21 · WRK-04 Tasks inside a contract** (unscoped).
- [ ] **V2-T22 · WRK-05 Visual feedback on creative work** (unscoped). Pinned annotations and markup.
- [ ] **V2-T23 · WRK-06 Voice or video calls** (unscoped). **Open question:** which third-party provider, and what it costs.
- [ ] **V2-T24 · WRK-07 Secure document vault** (unscoped). For client financial documents, with access control, expiry and an access log.
- [ ] **V2-T25 · MSG-09 Voice notes in chat** (unscoped).

## Payments and money
- [ ] **V2-T26 · PAY-12b MoMo recurring mandates for retainers** (unscoped). Only if Paystack or another provider supports them in Ghana.
- [ ] **V2-T27 · PAY-14 Split-fee option** (unscoped). The client covers part or all of the freelancer's fee.
- [ ] **V2-T28 · PAY-16 Second payment rail** (unscoped). Hubtel or Flutterwave as a fallback when Paystack is down.
- [ ] **V2-T29 · DSP-07 Formal arbitration for large contracts** (unscoped). A fee formula and a third-party arbitrator.
- [ ] **V2-T30 · TNS-10 Advanced fraud signals** (unscoped). Device fingerprinting and risk scoring on payouts.

## Reputation
- [ ] **V2-T31 · REP-10 Freelancer levels with published criteria** (unscoped). For example New, Rising, Established and Top Rated, each with perks such as faster clearance.
- [ ] **V2-T32 · REP-11 Review prompts on retainers** (unscoped). A prompt every 3 months.

## AI
- [ ] **V2-T33 · AI-05 Pricing guidance** (unscoped). Typical GHS price ranges by category, built from real contract data.
- [ ] **V2-T34 · AI-06 Help assistant** (unscoped). Answers questions about fees, payouts and disputes.
- [ ] **V2-T35 · AI-07 Dispute summariser for mediators** (unscoped). Internal tool for the ops team.

## Freelancer business toolkit
- [ ] **V2-T36 · BIZ-03 Invoices to off-platform clients** (unscoped). In GHS, with a MoMo or card pay link.
- [ ] **V2-T37 · BIZ-04 Payment links** (unscoped). One-off or recurring.
- [ ] **V2-T38 · BIZ-05 Proposal and contract builder with e-signature** (unscoped).
- [ ] **V2-T39 · BIZ-06 Pro analytics** (unscoped).
- [ ] **V2-T40 · BIZ-07 Capacity controls and calendar** (unscoped).

## Tax and compliance (deferred by D-003)
- [ ] **V2-T41 · TAX-05 WHT engine** (unscoped).
  - **What it is:** tracks cumulative payments per client and freelancer against the GHS 2,000 threshold, applies 7.5% in "client withholds" mode, and supports a "platform withholds" mode only if the tax adviser says it is needed.
- [ ] **V2-T42 · CLT-04 WHT certificates for corporate clients** (unscoped). Also feeds freelancers' WHT credit reports (V1.5-T45).
- [ ] **V2-T43 · TAX-06 VAT on quotes and invoices** (unscoped). For VAT-registered freelancers: VAT plus NHIL plus GETFund (about 20% combined).
- [ ] **V2-T44 · TAX-07 GigWura's own E-VAT invoicing** (unscoped). Through GRA's VSDC API, once GigWura passes the GHS 750k VAT threshold.
- [ ] **V2-T45 · TAX-08 Compliance hub content** (unscoped). A GRA deadline calendar and VAT/E-VAT and SSNIT/PAYE guides.

## Monetisation
- [ ] **V2-T46 · GRO-06 GigWura Pro subscription** (unscoped). Lower fee, more visibility, analytics and faster payouts. **Open question:** pricing in GHS.

## Admin and platform
- [ ] **V2-T47 · ADM-12 Campaigns and broadcasts** (unscoped). Email, SMS and WhatsApp messages to user segments.
- [ ] **V2-T48 · PLT-06 Native Android app** (unscoped). Validate demand first.
- [ ] **V2-T49 · PLT-07a Native iOS app** (unscoped). Optional in V2.
