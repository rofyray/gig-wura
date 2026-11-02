# GigWura: Feature Research and Product Feature Catalogue

> **GigWura**: *Your skills. Your work. Your rules.* Find freelance talent. Get hired.
> A Ghana-focused freelance marketplace that connects online businesses with freelancers in **accounting**, **digital marketing** and **administrative work**.

| | |
|---|---|
| **Document version** | 1.0 |
| **Research date** | 1 November 2026 |
| **Status** | Research input for scoping. **No decisions are locked.** The phase tags are recommendations to challenge. |
| **Platforms studied** | Upwork, Freelancer.com, Fiverr (incl. Pro and Go), Guru, PeoplePerHour, Contra, Toptal, 99designs, plus Ghana market, regulation and payments context |

---

## Table of contents

1. [How to use this document](#1-how-to-use-this-document)
2. [Executive summary: the 12 findings that matter most](#2-executive-summary-the-12-findings-that-matter-most)
3. [Product principles derived from the research](#3-product-principles-derived-from-the-research)
4. [Competitor snapshot](#4-competitor-snapshot)
5. [Ghana context that shapes the product](#5-ghana-context-that-shapes-the-product)
6. [Master feature catalogue](#6-master-feature-catalogue)
   - 6.1 Accounts and onboarding (ACC)
   - 6.2 Identity, verification and badges (VER)
   - 6.3 Freelancer profiles and portfolio (PRO)
   - 6.4 Services and packages, a productised catalogue (SRV)
   - 6.5 Job posting (JOB)
   - 6.6 Discovery, search and matching (DIS)
   - 6.7 Proposals (PRP)
   - 6.8 Contracts and payment types (CON)
   - 6.9 Workroom and collaboration (WRK)
   - 6.10 Payments, Secure Pay and payouts (PAY)
   - 6.11 Reviews, reputation and ranking (REP)
   - 6.12 Cancellations, refunds and disputes (DSP)
   - 6.13 Trust, safety and moderation (TNS)
   - 6.14 Messaging, notifications and support (MSG)
   - 6.15 AI features (AI)
   - 6.16 Freelancer business toolkit (BIZ)
   - 6.17 Client and business tools (CLT)
   - 6.18 Tax, legal and compliance (TAX)
   - 6.19 Growth, monetisation and community (GRO)
   - 6.20 Admin and operations console (ADM)
   - 6.21 Platform and UX (PLT)
7. [Category taxonomy for the three verticals](#7-category-taxonomy-for-the-three-verticals)
8. [Monetisation and fee model options](#8-monetisation-and-fee-model-options)
9. [Anti-patterns to avoid](#9-anti-patterns-to-avoid)
10. [Phased roadmap summary (V1 through V3+)](#10-phased-roadmap-summary)
11. [Open questions and items to verify before build](#11-open-questions-and-items-to-verify-before-build)
12. [Appendices: reference data and sources](#12-appendices)

---

## 1. How to use this document

- **Sections 2–5** give the context: what we learned, the principles that follow from it, how competitors compare, and the Ghana-specific constraints.
- **Section 6** is the **master feature catalogue**. Each feature has a stable **ID** (e.g. `PAY-02`) so later documents (PRDs, designs, tickets) can refer to it. Each row says which platform inspired it and gives a **recommended phase**.
- **Section 10** collects all the phase tags into one roadmap view. **V1 is the absolute core** needed to launch.
- **Section 11** lists what must be confirmed (legal, payments, tax, market) before or during build.

### Phase legend

| Tag | Meaning |
|---|---|
| **V1** | **Absolute core.** The marketplace cannot launch without it. |
| **V1.5** | **Fast follow.** High value but not blocking launch; ship within roughly 1–3 months after launch. |
| **V2** | **Growth.** Build once there is liquidity: real clients and freelancers transacting. |
| **V3+** | **Later or ambitious.** Build only if the strategy calls for it. |

### Source key (the "Inspired by" column)

| Code | Platform | Code | Platform |
|---|---|---|---|
| UW | Upwork | PPH | PeoplePerHour |
| FL | Freelancer.com | CO | Contra |
| FV | Fiverr | TT | Toptal |
| GU | Guru | 99 | 99designs |
| **GH** | Ghana-specific requirement (regulation, payments, culture) | **GW** | GigWura original: a gap no competitor fills |

---

## 2. Executive summary: the 12 findings that matter most

1. **None of the 8 platforms supports mobile money, GHS pricing or the Ghana Card. This is GigWura's biggest opening.** Ghanaian freelancers lose money at every step: USD pricing → Payoneer or a $25–$50 wire → FX spread → bank → MoMo. PayPal still cannot *receive* payments in Ghana. Payoneer is gone from Guru and 99designs. GHS pricing with MoMo in and MoMo out removes the biggest pain point all of the incumbents leave unsolved.
2. **Users hate fees and paying to apply more than anything else.** Fiverr takes 20% from the seller and adds 5.5% plus $3.50 for the buyer, and is now facing a class action over hidden fees. PPH takes 20% on small jobs. Freelancer.com charges a $5 minimum fee. Upwork's Connects and Guru's or PPH's bid credits mean paying to apply. Contra's backlash shows that **honesty about fees matters more than how low the headline number is**: it was criticised for "0% commission" marketing while charging flat fees.
3. **Every major platform supports two ways to buy:** (a) **post a job and receive proposals**, and (b) **buy a ready-made package** (Fiverr Gigs, Upwork Project Catalog, PPH Offers, Contra Services). Ghanaian SMEs already think in packages, such as "monthly social media handling" or "monthly books".
4. **Retainers and recurring work must be first-class.** Bookkeeping and VA work is monthly by nature. Guru has a "Recurring" payment type, Contra has "invoice billing", and Fiverr restricts subscriptions to Level 1 sellers and above. GigWura should make the monthly retainer a core contract type from day one.
5. **Payment protection ("escrow") is the core of trust, but in Ghana holding funds is regulated.** The Payment Systems and Services Act 2019 (Act 987) requires a Bank of Ghana licence. **Run "Secure Pay" through a licensed PSP (Paystack) and fund one milestone at a time.** Avoid the word "escrow" until legal counsel signs off.
6. **Ghana Card verification must now be biometric.** Regulation L.I. 2523 has a transition period ending 2 Nov 2026, and storing photos or scans of the card is prohibited. The usual "upload a photo of your ID" KYC flow is **non-compliant in Ghana**. Use an NIA-approved verification route.
7. **Trust is the core product problem in Ghana.** Ghana lost GHS 19M to cybercrime in Jan–Sep 2025, up 17%. Quality vetting is a selling point: PPH hand-approves every freelancer, and Toptal's "top 3%" drives its brand. That, together with verified badges and reviews only from paid contracts, should be central to the brand.
8. **AI is now standard at the top end.** Examples are Upwork Uma (job posts, Recruiter shortlists, AI interviews), Fiverr Mira (an AI "headhunter") and PPH Phoenix. For SMEs who don't know how to write a brief, AI-assisted job posting and matching is very useful. **Fiverr's Mira does not broadcast jobs under $500**, which is exactly GigWura's market.
9. **Opaque ranking, unexplained suspensions and robotic support are complaints on every platform**, including Upwork's JSS (Job Success Score), Fiverr's "shadow bans" and Contra's frozen withdrawals. **Transparency costs little and sets GigWura apart:** show the score breakdown, give reasons, have an appeals path, and offer human WhatsApp support.
10. **The freelancer business-tools gap just widened.** Fiverr Workspace (invoices, contracts, CRM) **shut down on 1 March 2026**. Contra's toolkit (proposals, contracts, invoices, payment links) is loved but isn't built for Ghana.
11. **Depth in specific job categories can set GigWura apart.** Fiverr *bans ads* in Accounting & Bookkeeping. No competitor offers Ghana compliance tools such as GRA filing, VAT and E-VAT, withholding tax (WHT) or SSNIT/PAYE support. Help with Ghana's 2026 VAT overhaul is a reason for SMEs to buy.
12. **Tax changes now favour a local platform.** Since 15 Oct 2026, Ghanaian cards and wallets pay **about 20% VAT at the point of payment** to foreign digital platforms such as Upwork and Fiverr (RTVAT). A resident platform below the VAT threshold has a built-in price advantage.

---

## 3. Product principles derived from the research

| # | Principle | What it means in practice | Evidence |
|---|---|---|---|
| 1 | **Ghana-first, open to the world** | Priced in GHS, local rails and local trust signals. Diaspora and foreign clients welcome later. | PPH's "Built for the UK, open to the world" positioning |
| 2 | **Local money, fast** | MoMo and bank in and out. Payouts in hours, not 14 days. | Fiverr's 14-day clearance, PPH's 14 days and 99designs' 6–10 days are all hated |
| 3 | **Honest, simple fees** | One visible fee line at every step. No paying to apply at launch. No punitive minimums. | Fiverr fee lawsuit, Freelancer.com's $5 minimum, Upwork Connects, Contra's "0%" backlash |
| 4 | **Trust by default** | Every freelancer is ID-verified and approved, every payment is protected, and every review comes from a paid contract. | PPH hand-approval, Toptal vetting, Guru's lack of vetting leading to scams |
| 5 | **Built for retainers** | Monthly contracts, auto-renewing cycles, recurring checklists. | Guru Recurring, Contra invoice billing, Ghana's "monthly handling" norm |
| 6 | **Mobile-first, low data, WhatsApp-native** | Android-first PWA, light pages, WhatsApp notifications and support. | About 80% Android, WhatsApp used by 90–93% of internet users, data costs |
| 7 | **Rules people can see** | Explain ranking, explain enforcement actions, publish dispute timelines and appeals. | JSS, CERT and Success Score are all opaque; Fiverr has no appeal process |
| 8 | **Humans plus AI** | AI does the grunt work (briefs, matching, drafts). Humans handle trust (approval, disputes, support). | Upwork Uma, Fiverr Mira and PPH Phoenix alongside Toptal's human matchers |

---

## 4. Competitor snapshot

| Platform | Model | Freelancer fee | Client fee | Best features to borrow | Main pain points |
|---|---|---|---|---|---|
| **Upwork** | Open marketplace: proposals plus Project Catalog | **0–15% variable** since May 2025 (about 10% typical) | 5% marketplace fee plus $0.99–$14.99 contract initiation fee (Basic plan) | JSS and badges (Rising Talent, Top Rated, Expert-Vetted); Uma AI (job posts, Recruiter shortlists, AI interviews, meeting summaries); milestone escrow; Work Diary; video meetings; Direct Contracts | Connects (paying to apply), opaque variable fees, suspensions and ID re-verification loops, opaque JSS, Specialized Profiles deleted in May 2026 |
| **Freelancer.com** | Bidding plus contests | **10% or $5 minimum** | 3% or $3 | Contests (with guarantees); project upgrades (Urgent, Sealed, NDA); milestone payments; AI description from 3 questions; staged dispute process | Bid spam (about 57 bids per project, 67% within 60 seconds), $5 minimum fee, $99 paid verification badge, $50 minimum withdrawal, 30% off-platform penalty |
| **Fiverr** | Productised Gigs | **20%** | 5.5% plus $3.50 on orders under $200 | Gig packages (Basic, Standard, Premium); requirements form that starts the clock; public level criteria; **Mira AI headhunter**; subscriptions, milestones and hourly; Share Draft; private reviews; paid consultations | Fee stacking (about 28% take rate), 14-day clearance, cancellations auto-accepted after 48 hours, opaque ranking and "shadow bans", paid upsells, no appeal process, ads banned for accounting |
| **Guru** | Bids plus WorkRoom | **5–9% by plan** | 2.9% handling fee (offset by cashback for eCheck or wire) | **WorkRoom** (tasks, files, audit log); **4 payment types including Recurring**; SafePay; AutoPay and AutoFund; split fee; **referral reward for bringing your own employer** (15% of fees for 8 quarters); simple arbitration formula | No vetting (scams), feedback can be curated, defaults to "Satisfied", dated UX, Payoneer dropped, USD only |
| **PeoplePerHour** | Proposals plus Offers, UK-first | **20%** below £250 per buyer, **7.5%** up to £5k, **3.5%** above | £0.60 plus 10% | **Hand-approved freelancers**; Offers (packages); Phoenix AI; **double-blind reviews**; CERT levels; **clearance that shortens with trust (14, 7, 3 days)**; clear service-level rules; regional branding | 20% on small jobs, opaque CERT, no working mobile app, 10% dispute fee paid by freelancers, dormant-balance fee |
| **Contra** | Commission-free, portfolio-first toolkit | 0% commission; flat $15 or $29 per payment on the free plan | Payment processor fees | Portfolio site; proposals, contracts, invoices and **payment links (including recurring)**; **Verified Projects**; **Discovery Score with tips to improve**; Co-Agent AI intake; Expert badges from tool vendors | Thin job board, frozen withdrawals and slow KYC, "0% commission" backlash, unexplained bans |
| **Toptal** | Curated top 3% with human matchers | 0% (margin built into the client rate) | Blended rate plus $79 per month subscription | **5-step screening**; **matches in 24–48 hours**; **no-risk trial**; Finance and Support & Operations talent lines (very relevant to GigWura); TopTracker; managed delivery | Opaque markup, unpaid test project, freelancers can sit on the "bench" with no work, nothing for juniors |
| **99designs** | Design contests plus 1-to-1 projects | 5%, 10% or 15% by designer level, plus a 20% introduction fee on new clients | 5% platform fee | Contest flow; **visual feedback tools** (pins, markup, polls); design handover with copyright transfer; money-back guarantee; curated designer pool | Spec work (unpaid entries), cost, Hyperwallet-only payouts since Feb 2026, $25 minimum payout |

> **Local competitors to watch:**
> - **Jobberman**: full-time jobs board with no escrow or projects.
> - **Tonaton**: classifieds.
> - **ChaleGig**: early-stage "AI-powered gig platform" in Ghana; traction unverified. **Watch closely.**
> - **Gigship** and **TrueHive**: status unverified.
> - **Terawork**: Nigeria; the closest regional analogue, with escrow and a 7–13% commission.
>
> **No platform found combines** Ghana Card verification, MoMo milestone payments, GHS pricing, WHT handling and depth in accounting, marketing and VA work.

---

## 5. Ghana context that shapes the product

### 5.1 Payments
- **Mobile money is the main payment rail.**
  - 80.5M registered and 26.7M active MoMo accounts (Dec 2025), with about GHS 4.5 trillion transacted in 2025.
  - There are only about 5.7M bank debit cards.
  - Support **MTN MoMo** first (about 72% of voice subscriptions and 80% of data), then **Telecel Cash** and **AT Money**.
- **Paystack Ghana is the most practical gateway.**
  - Collection fee: 1.95% on local cards, MoMo and bank transfers, and 1.95% on international cards.
  - Payouts: **GHS 1 per transfer to MoMo**, GHS 8 to a bank.
  - It supports subaccounts and multi-split (on by default in Ghana).
  - **It settles in GHS only.**
- **Fallback gateways:** Hubtel (also provides SMS and USSD) and Flutterwave (BoG Enhanced PSP licence).
- **Stripe is not directly available** (it redirects to Paystack). **PayPal still cannot receive payments in Ghana.**
- **MoMo wallet limits per day by KYC tier:** GHS 3,000, 15,000 or 25,000. Large payouts may need a bank option, or a payout split over several days.
- **The E-Levy was repealed on 2 Apr 2025**, so MoMo payouts no longer carry the 1% levy.
- **Holding client funds needs a BoG licence** under Act 987 (any "electronic platform for payment or receipt of funds").
  - Collect through a licensed PSP and release funds per milestone.
  - Get legal sign-off before launch.
  - Licensed escrow-as-a-service partners in Accra (Paylock, Tribus Secure) are worth evaluating; their licensing status is unverified.
- **GHS must be the contract currency.**
  - Pricing local deals in USD is restricted (BoG and Foreign Exchange Act rules).
  - USD can be shown as a reference for diaspora clients.
  - The cedi lost 7.9% in H1 2026; it trades at about GHS 11.6–12.3 to the USD.

### 5.2 Identity and data
- **Ghana Card: L.I. 2523 (2026)**
  - Verification must be **biometric**, through the NIA Identity Verification System/Services Platform (IVSP) or an approved route.
  - **Organisations may not request, photocopy, scan or store images of the card.**
  - Fines are GHS 6,000–24,000, and the organisation can be suspended from IVSP.
  - Vendors include **Smile ID** (Ghana Card plus selfie liveness), **Dojah** (Ghana Card lookup and GhanaPost GPS validation) and **Youverify**. Confirm with the vendor and NIA that each route is L.I. 2523-compliant.
- **The Ghana Card PIN is the individual's TIN**, so verifying the card also gives the freelancer's tax ID for WHT and receipts.
- **GhanaPost GPS digital addresses** (e.g. AK-012-3456) are standard in KYC.
- **Business verification (ORC)** is manual: there is no public API.
  - **92.3% of Ghanaian businesses are informal**, so business verification must be an **optional badge, not a requirement**.
- **Data Protection Act 2012 (Act 843)**
  - Registering with the Data Protection Commission is required before processing personal data, and renews every 2 years.
  - A new Data Protection Bill (2025) is pending.

### 5.3 Tax
- **Withholding tax (WHT): 7.5% on services**
  - Resident *non-individuals* withhold it: companies, NGOs and government.
  - It applies once payments to the same supplier exceed GHS 2,000 cumulatively in a year.
  - Remittance is due within 15 days after month-end.
  - It is a credit against the freelancer's income tax, not a final tax.
  - Individual clients, such as Instagram sellers, generally don't withhold.
- **VAT Act 2025 (from 1 Jan 2026)**
  - 15% VAT plus 2.5% NHIL plus 2.5% GETFund, about 20% in total.
  - The flat-rate scheme is abolished.
  - The **GHS 750,000 threshold now covers services**, so most freelancers sit below it.
  - E-VAT (GRA-certified e-invoicing) is mandatory once registered.
- **The agent vs principal decision** drives WHT and VAT obligations:
  - If GigWura acts as an **agent**, the client withholds.
  - If GigWura is the **principal or merchant of record**, GigWura withholds.
  - **This needs a Ghanaian tax adviser.**

### 5.4 Professional credentials (badge sources)
- **ICAG (accountants):** has a member verification route; only ICAG-licensed members may sign **statutory audits**.
- **ACCA:** public member register.
- **CIMA**, **CITG** (Chartered Institute of Taxation, Ghana) and **CIMG** (Chartered Institute of Marketing Ghana).
- **Google Career Certificates** (100k scholarships via One Million Coders), Meta Blueprint, HubSpot: all verifiable by URL.

### 5.5 UX and infrastructure
- **Devices:** about 80% Android (Samsung 26%, Tecno 18%, Infinix 10.5%, itel 5%) and Apple about 17%. Many are low-to-mid-range.
- **Data:** costs about GHS 6/GB on average and is still felt as expensive, so design for **low bandwidth**.
- **WhatsApp:** used by 90–93% of internet users.
  - WhatsApp Business API utility templates cost about $0.005 each in Africa.
  - WhatsApp OTP can be cheaper or more reliable than SMS.
- **SMS OTP:** Hubtel, Arkesel, mNotify; the sender ID must be registered.
- **MoMo payments are asynchronous** (push prompt, then PIN approval), so design for pending states and webhook confirmation.
- **Language:** English for the UI, plus Twi and Pidgin in marketing copy. Show a **"languages spoken" filter** (Twi, Ga, Ewe, Fante, Dagbani, Hausa), because clients often want a provider who can talk to *their* customers.

### 5.6 Business norms (validate with interviews)
- **How SMEs find help today:** referrals, WhatsApp groups and status updates, Instagram DMs, LinkedIn.
- **Pricing:** highly price-sensitive. **Monthly retainers** and **fixed packages** are the natural unit; hourly billing is uncommon (unverified).
- **Payment norm:** **50% upfront, balance on delivery**, by MoMo. This maps neatly onto a two-milestone default.
- **Indicative rates (weak sources):**
  - VA: GHS 1,500–6,000/month
  - Social media management: GHS 1,500–7,000/month
  - Micro-business retainers: GHS 500–3,000/month
  - Validate these with 20–30 interviews.

---

## 6. Master feature catalogue

> Each table row is one feature. **Phase** is a recommendation.
>
> Notes:
> - ⭐ marks a feature that sets GigWura apart.
> - ⚖️ marks a feature that needs legal, regulatory or tax sign-off.

### 6.1 Accounts and onboarding (ACC)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| ACC-01 | Sign up with phone or email | Phone (OTP) or email and password; Google sign-in | UW, GU, FV | **V1** |
| ACC-02 | One account, two modes | Choose "I want to hire" or "I want to work" at signup, and switch modes on the same account later | FL, FV, CO | **V1** |
| ACC-03 | Guided onboarding and completeness meter | Checklist plus a profile-strength percentage, with tips | CO, UW | **V1** |
| ACC-04 | Phone verification | SMS OTP (no VoIP numbers), with WhatsApp OTP as fallback | FV, GU, GH | **V1** |
| ACC-05 | Two-factor auth for money actions | OTP required for payouts, new payout methods and phone changes | CO, FV | **V1** |
| ACC-06 ⭐ | Freelancer application review | Profiles are **hand-approved within 48 hours** before going live. Clear rejection reasons (real photo, no contact details, complete portfolio) and a defined path to re-apply. | PPH, 99 | **V1** |
| ACC-07 | Client business profile | Business name, **entity type** (individual, sole proprietor, company, NGO, government; drives WHT), industry, size, social and shop links | FV Pro, GH | **V1** |
| ACC-08 | Data rights | Deactivate account, export data, request deletion (Act 843) | GH | **V1** |
| ACC-09 | Import profile from LinkedIn or CV | Upload a CV or paste a LinkedIn URL, and AI pre-fills the profile | CO "Portfolio Magic" | V1.5 |
| ACC-10 | Agency or company accounts | One agency profile with team members, roles (owner, manager, finance) and a shared earnings view | UW Agency, GU | V2 |
| ACC-11 | Client team accounts | Admin, billing manager and member roles; shared payment methods; spend approvals | FV Pro | V2 |
| ACC-12 | International and diaspora client accounts | Non-Ghana phone numbers and international cards; prices shown in GHS with a USD reference | PPH, GH | V2 |

### 6.2 Identity, verification and badges (VER)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| VER-01 ⭐⚖️ | **Ghana Card biometric verification** | Ghana Card PIN plus a **selfie liveness check** against NIA, via an L.I. 2523-compliant vendor or IVSP. **No card images are stored.** Required for freelancers before their first payout. | GH | **V1** |
| VER-02 | "Verified" badge | Shown on freelancer and client profiles once verified | GU, UW | **V1** |
| VER-03 | Client verification | Phone plus a verified payment method at V1; optional Ghana Card for clients at V1.5 | GU, UW | **V1** / V1.5 |
| VER-04 | Professional credential badges | ICAG, ACCA and CIMA (V1, manually verified by ops); CITG and CIMG (V1.5). Annual re-check of standing. | GH, TT Finance | **V1** (ICAG and ACCA) |
| VER-05 | Restricted categories | e.g. "Statutory audit" requires an ICAG practising licence; enforced in posting and services | GH | **V1** (as a rule) |
| VER-06 | Registered Business badge (optional) | ORC registration number, certificate review and company TIN. Optional, because 92% of businesses are informal. | GH | V1.5 |
| VER-07 | Digital certification badges | Google, Meta Blueprint, HubSpot, QuickBooks and Xero certificates, verified by credential URL or Credly | CO Expert badges | V1.5 |
| VER-08 | Verified Projects | Portfolio items linked to a completed, paid GigWura contract, showing the client name with their consent | CO | V1.5 |
| VER-09 | GhanaPost GPS address | Digital address captured and validated | GH | V1.5 |
| VER-10 | Skills assessments | Short timed tests per category, e.g. bookkeeping basics, Ghana VAT/E-VAT, Meta ads | UW, FL, TT | V2 |
| VER-11 ⭐ | **GigWura Elite (vetted tier)** | Toptal-style screening: communication check, domain test, live interview, and a **paid** short test project. Elite badge plus priority matching. Strong fit for accountants. | TT, FV Pro, UW Expert-Vetted | V2 |
| VER-12 | Re-verification and expiry reminders | Credential renewal prompts; periodic KYC refresh | GH | V2 |

### 6.3 Freelancer profiles and portfolio (PRO)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| PRO-01 | Core profile | Real-face photo, headline, bio, **region and city**, categories, skills tags | All | **V1** |
| PRO-02 ⭐ | Languages spoken | English, Twi, Ga, Ewe, Fante, Dagbani, Hausa, French and others, with proficiency. Filterable. | GH | **V1** |
| PRO-03 | Rates in GHS | Hourly guide rate, "starting from" project price and monthly retainer rate | GH | **V1** |
| PRO-04 | Tools and software | QuickBooks, Xero, Sage, Zoho Books, Excel, Meta Ads Manager, Canva, Google Workspace, Shopify, and others | TT Finance, CO | **V1** |
| PRO-05 | Portfolio | Images, PDFs (preview only, first pages), links. Images compressed on upload. | FV, UW, CO | **V1** |
| PRO-06 | Experience, education and certifications | Standard CV sections | UW | **V1** |
| PRO-07 | Work history and reviews | Completed GigWura contracts with reviews | All | **V1** |
| PRO-08 | Availability status | Available, limited or away (with a return date). "Away" hides services and pauses new orders, with an optional message. | FV, CO, UW | **V1** |
| PRO-09 | Case studies | Structured portfolio entries: problem, what I did, result. Collaborators can be tagged. | CO | V1.5 |
| PRO-10 ⭐ | Shareable profile link and share cards | `gigwura.com/@name` plus ready-made images for WhatsApp status, Instagram and LinkedIn ("Hire me on GigWura") | CO | V1.5 |
| PRO-11 | Response time and rate display | Average first-response time shown publicly | FV | V1.5 |
| PRO-12 | Profile stats for the freelancer | Views, search appearances, invites and conversion | CO, FV | V1.5 |
| PRO-13 | Intro video | Short optional video, compressed, with a data-saver poster frame | UW, FV | V2 |
| PRO-14 | Hide earnings | Privacy option for total earnings | UW Plus | V2 |
| PRO-15 | Personal portfolio website or custom domain | A portfolio site generated from the profile | CO Pro | V3+ |

### 6.4 Services and packages, a productised catalogue (SRV)

> This is the second way to buy alongside job posts. SMEs browse and buy fixed-scope packages instantly.

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| SRV-01 | Create a service listing | Title, category, description, gallery, delivery time, price in GHS | FV, UW Catalog, PPH Offers | **V1** |
| SRV-02 | Package tiers | Up to 3 tiers (Basic, Standard, Premium), each with its own scope, delivery time and revisions; or a single price | FV | **V1** |
| SRV-03 ⭐ | **Monthly or recurring packages** | e.g. "Monthly bookkeeping, up to 100 transactions: GHS X/month". Creates a retainer contract (CON-03). | FV subscriptions, GU, CO | **V1** |
| SRV-04 | Requirements form | Questions the buyer must answer. The **delivery clock starts only once the buyer submits**, and the order auto-cancels if there is no submission in N days. | FV | **V1** |
| SRV-05 | Request a custom quote | A "Request a quote" button on any service or profile | FV, GU | **V1** |
| SRV-06 | Custom offers from chat | Freelancer sends a tailored offer: scope, price, timeline, milestones or monthly | FV | **V1** |
| SRV-07 | Service moderation | Review before publishing; re-review after big edits | FV | **V1** |
| SRV-08 | Add-ons and extras | e.g. faster delivery, extra social posts, extra revision. Paid at checkout. | FV, PPH | V1.5 |
| SRV-09 | Service FAQs | Up to 10 FAQs per service | FV | V1.5 |
| SRV-10 ⭐ | Service templates for Ghana SMEs | Pre-filled scopes, e.g. "VAT/E-VAT setup", "Instagram handling, 12 posts/month", "WhatsApp Business catalogue setup", "GRA annual returns" | GW | V1.5 |
| SRV-11 | Paid consultations | Book a 30- or 60-minute call (video or phone) at a set price, with a written summary as the deliverable | FV, UW | V2 |
| SRV-12 | Cross-freelancer bundles | e.g. "Business starter pack": bookkeeping setup, Google Business Profile and WhatsApp catalogue | 99 bundles | V3+ |

### 6.5 Job posting (JOB)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| JOB-01 | Post a job | Title, category, description, skills, budget (fixed in GHS, a range, or monthly), timeline, experience level, attachments | All | **V1** |
| JOB-02 | Contract type at posting | One-off fixed price, milestones, or monthly retainer (hourly is V2) | GU, UW | **V1** |
| JOB-03 | Job templates per category | Pre-written briefs for common needs (bookkeeping, social media handling, VA) | GW | **V1** |
| JOB-04 | Visibility | Public (indexed by search engines) or invite-only; a "GigWura members only" option comes later | GU, UW | **V1** |
| JOB-05 | Invite freelancers | Invite from search, favourites or past hires | UW, GU | **V1** |
| JOB-06 | Location and language preference | Remote, or a Ghana region/city (for occasional on-site work), plus a preferred spoken language | UW, PPH, GH | **V1** |
| JOB-07 | Job moderation | Automatic and manual checks for scams, "pay to apply" requests, requests for off-platform payment and MLM | CO, FL | **V1** |
| JOB-08 ⭐ | Cap on proposals per job | Stop accepting after N proposals (e.g. 25–30), and show the count publicly. Reduces spam, saves freelancers' effort. | GW (Freelancer.com bid spam) | **V1** |
| JOB-09 ⭐ | AI-assisted job post | The client answers 3–5 guided questions or types a rough description, and AI writes a structured brief to edit | FL, UW Uma, FV Mira | V1.5 |
| JOB-10 | Screening questions | Client-defined questions that applicants must answer | UW, FV Briefs | V1.5 |
| JOB-11 ⭐ | Ghost-job prevention | "Still hiring?" nudges, auto-close after inactivity, and an "Actively hiring" indicator | GW (Upwork, PPH, Contra pain) | V1.5 |
| JOB-12 | Urgent or featured job upgrade | Paid boost of a job post | FL, PPH, GU | V2 |
| JOB-13 | Confidential job and NDA | Brief hidden until an NDA is signed; useful for financial records | FL, PPH, 99 | V2 |

### 6.6 Discovery, search and matching (DIS)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| DIS-01 | Category browsing | Category, then subcategory, with landing pages | FV | **V1** |
| DIS-02 | Keyword search | Across freelancers, services and jobs, with suggestions | All | **V1** |
| DIS-03 | Core filters | Category, price or budget (GHS), delivery time, rating, **Verified**, **credential (ICAG, ACCA, etc.)**, language spoken, region, availability | FV, UW, PPH | **V1** |
| DIS-04 ⭐ | Transparent sort and ranking | Sort by relevance, rating, response time or newest, with a public "How ranking works" page | CO (vs FV and UW opacity) | **V1** |
| DIS-05 ⭐ | **Concierge hiring ("Tell us what you need")** | The client submits a need on the web or **WhatsApp**, and the GigWura team sends 2–3 hand-picked verified freelancers within 24–48 hours. **Done manually by ops at launch**, AI-assisted later. | TT, FV Pro PM | **V1** (manual) |
| DIS-06 | Favourites and saved lists | Save freelancers and services; organise them in lists | FV, 99 | V1.5 |
| DIS-07 | Saved searches and job alerts | Freelancers get instant alerts for matching jobs (push, email, WhatsApp) | UW, PPH | V1.5 |
| DIS-08 | Recommended jobs for freelancers | "Job matches" based on skills and services | GU | V1.5 |
| DIS-09 | Recommended freelancers for a job | "Top matches" shown on the client's job page | UW, PPH | V1.5 |
| DIS-10 ⭐ | New-freelancer visibility boost | Verified newcomers get rotating exposure so they aren't stuck with zero reviews | GW (Fiverr and Upwork cold-start pain) | V1.5 |
| DIS-11 | SEO landing pages | e.g. "Hire a bookkeeper in Kumasi", "Social media manager in Accra" | CO, TT | V1.5 |
| DIS-12 ⭐ | AI matching and shortlist | AI reads the brief, ranks and invites the top 3–5, and explains why each fits. **Works for small budgets**, unlike Mira's $500 floor. | UW Uma Recruiter, FV Mira, PPH Phoenix | V2 |
| DIS-13 | Hide a listing | The client hides a service or freelancer from their own results | FV | V2 |

### 6.7 Proposals (PRP)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| PRP-01 | Submit a proposal | Cover letter, price (fixed, per milestone or monthly), timeline, attachments, screening answers | All | **V1** |
| PRP-02 ⭐ | **Free proposals with a fair allowance** | **No paying to apply at launch.** A monthly allowance (e.g. 30) plus the per-job cap (JOB-08) controls spam. | GW (Upwork Connects, Freelancer.com bids, PPH credits pain) | **V1** |
| PRP-03 | Fee preview | "You'll receive GHS X after fees" shown before submitting | UW | **V1** |
| PRP-04 | Proposal management for clients | Compare, shortlist, archive, decline with a reason (notifies the freelancer), message | UW, PPH | **V1** |
| PRP-05 | Edit or withdraw a proposal | Allowed until the client acts on it | UW | **V1** |
| PRP-06 | Interview step | Chat before hiring (V1); voice or video call (V2) | UW | **V1** / V2 |
| PRP-07 | Relevance sorting | Proposals grouped as "Recommended" or "Others" | PPH | V1.5 |
| PRP-08 | Spam and copy-paste detection | Flags generic, duplicate or bot-like proposals | GW (Freelancer.com pain) | V1.5 |
| PRP-09 | AI proposal helper | Drafts a proposal from the profile and the job, with limits so it doesn't create spam | UW Uma | V2 |
| PRP-10 | Bid insights | Shows the range of other proposals' prices | UW Plus, FL | V2 |
| PRP-11 | Credit refunds on ghost jobs | *If* proposal credits are ever introduced, refund them when a job closes without a hire | GW | V2 |
| PRP-12 | Boosted proposals | Paid ranking. **Deliberately deferred**, because it hurts fairness. | UW | V3+ |

### 6.8 Contracts and payment types (CON)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| CON-01 | Offer, then accept, then contract | Scope, deliverables, price, timeline, revisions and terms, on GigWura's standard terms | UW, GU Agreement | **V1** |
| CON-02 ⭐ | **Fixed price with milestones** | Each milestone is funded before work starts. **Default template: 50% / 50%**, matching the local "part payment upfront" norm. | UW, FL, GU, 99, GH | **V1** |
| CON-03 ⭐ | **Monthly retainer contract** | A new cycle is created every month. The client funds each cycle (or it is auto-charged, PAY-12). Auto-renews. Cancel or pause with notice. A summary is generated each cycle. | GU Recurring, CO invoice billing, FV subscriptions | **V1** |
| CON-04 | Delivery and approval flow | Submit delivery, then the client approves or requests a revision (counted against the allowance). **Auto-approves after N days** (e.g. 5–7) with reminders. | FV, PPH | **V1** |
| CON-05 | End a contract | Either party can end it with a reason; feeds into reviews | UW, FV | **V1** |
| CON-06 | Contract activity log | Every event (funding, delivery, approval, change, message) logged with a timestamp. This is the evidence for disputes. | GU WorkRoom, PPH WorkStream | **V1** |
| CON-07 | Standard terms and IP transfer | IP transfers on payment by default; confidentiality clause | PPH, 99 | **V1** |
| CON-08 | Contract change requests | Proposed changes to scope, price or date, with versions and mutual acceptance | GU Agreement | V1.5 |
| CON-09 | Share a draft | Send work in progress without starting the approval clock or using a revision | FV | V1.5 |
| CON-10 | Delivery extension request | The freelancer asks for more time; the client accepts or declines within 48 hours | FV | V1.5 |
| CON-11 | Bonuses and tips | Clients reward freelancers; **no fees on tips** | CO, FV | V1.5 |
| CON-12 | Hourly contracts | Weekly hour cap, timesheets (manual entries plus a simple timer, **no screenshot surveillance**), client approval, auto-invoice weekly | UW, GU, PPH, TT | V2 |
| CON-13 | Task-based or per-unit pricing | e.g. per invoice entered, per post designed, per transcript minute | GU, PPH per-item | V2 |
| CON-14 | NDA and custom contract terms | Upload a custom NDA or terms | FL, 99 | V2 |
| CON-15 ⭐ | Direct contracts (bring your own client) | Freelancers bring existing off-platform clients onto GigWura for protection and invoicing, at a reduced fee | UW Direct Contracts, CO, GU | V2 |
| CON-16 | Trial guarantee (Elite) | First week or milestone with a free replacement if it isn't a fit | TT | V3+ |

### 6.9 Workroom and collaboration (WRK)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| WRK-01 ⭐ | **Workroom for each contract** | One place with tabs for Messages, Files, Milestones and Payments, Deliveries, and Activity log | GU WorkRoom, PPH WorkStream | **V1** |
| WRK-02 | File sharing | Size limits, image compression, and link-sharing (Drive, Dropbox) for large files | FV, GH | **V1** |
| WRK-03 ⭐ | Retainer checklists | Recurring deliverable checklists per cycle, e.g. monthly bookkeeping: bank reconciliation, P&L, VAT return filed | GW | V1.5 |
| WRK-04 | Tasks inside a contract | Assign, due date, status, and a thread per task | GU | V2 |
| WRK-05 | Visual feedback on creatives | Pin comments on a spot of an image or design, freehand markup | 99 | V2 |
| WRK-06 | Voice or video calls | In-app calls, with notes | UW, FV | V2 |
| WRK-07 ⭐ | Secure document vault | Client financial documents (bank statements, receipts) with access control, expiry and an access log. Supports the accounting category. | GW | V2 |
| WRK-08 | Share a poll | The client shares 2–8 creative options with their own customers or friends to vote on | 99, CO Taste Test | V3+ |
| WRK-09 | AI work summaries | Monthly or weekly AI recaps of retainer activity | UW Uma | V3+ |

### 6.10 Payments, Secure Pay and payouts (PAY)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| PAY-01 ⭐ | **MoMo-first checkout** | MTN MoMo, Telecel Cash and AT Money (push prompt then PIN), local and international cards, and bank transfer, all via Paystack | GH | **V1** |
| PAY-02 ⭐⚖️ | **Secure Pay (payment protection)** | The client funds a milestone or monthly cycle upfront. The funds are held through a **licensed PSP** and not GigWura's own account. They are released on approval, or auto-released after N days. Legal review under Act 987 is needed before launch. | UW, FV, GU SafePay, PPH | **V1** |
| PAY-03 | GHS wallet / balance | Shows each amount's stage: **In Secure Pay**, **Clearing** or **Available**, with a full transaction history | FV, GU Cash Account | **V1** |
| PAY-04 ⭐ | **Payouts to MoMo and bank** | Payouts to all MoMo networks and Ghanaian banks. The account name is checked before paying. GigWura may absorb the GHS 1 MoMo fee. | GH | **V1** |
| PAY-05 | Short clearance period | Short default (e.g. 3 days) at V1. At V1.5 it gets shorter as trust grows: new users, then established, then instant for trusted users. | PPH (14/7/3), FV | **V1** / V1.5 |
| PAY-06 | MoMo wallet-limit handling | Warns when a payout exceeds the MoMo KYC-tier limit, suggests a bank payout, or splits the payout across days | GH | **V1** |
| PAY-07 | Async payment states | Handles pending MoMo approvals, webhooks, retries, timeouts and clear failure messages | GH | **V1** |
| PAY-08 | Receipts and invoices | Client receipt or invoice for every payment, and a freelancer earnings statement. Includes the disclosures required by Act 772 (Ghana's Electronic Transactions Act). | GH | **V1** |
| PAY-09 ⭐ | **Fee transparency everywhere** | The fee shows as one clear line at checkout, in the proposal preview and at payout. No hidden minimums. | GW (Fiverr lawsuit, Freelancer.com $5 minimum) | **V1** |
| PAY-10 | Refunds | Refund to the original payment method, or to GigWura credit if the client chooses | FV | **V1** |
| PAY-11 | Automatic payouts | Paid out instantly on release, or batched daily or weekly | 99 Hyperwallet auto-payouts | V1.5 |
| PAY-12 | AutoFund for retainers | Saved card auto-charged each cycle at V1.5. MoMo recurring mandates at V2, if the provider supports them. | GU AutoPay / AutoFund | V1.5 / V2 |
| PAY-13 | Client spend reports | Exports by month and by freelancer as CSV or PDF | FV Pro | V1.5 |
| PAY-14 | Split-fee option | The client can choose to cover part or all of the freelancer's fee | GU | V2 |
| PAY-15 | Diaspora and international clients | International cards accepted, GHS shown with a USD reference, settled in GHS | PPH, GH | V2 |
| PAY-16 | Second payment rail | Hubtel or Flutterwave as a fallback for redundancy | GH | V2 |
| PAY-17 | USD wallets and payouts | Needs a different licensed partner | — | V3+ |

### 6.11 Reviews, reputation and ranking (REP)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| REP-01 | Two-way reviews from paid contracts only | Client and freelancer review each other. **Only completed, paid contracts** can be reviewed. | All | **V1** |
| REP-02 | Double-blind publishing | A review is published when both parties have submitted, or when the window closes (e.g. 14 days) | PPH, FV | **V1** |
| REP-03 | Multi-dimension ratings | Quality, communication, timeliness and value, each 1–5, plus written text | FV | **V1** |
| REP-04 | One public reply | The reviewed party can post one public response | FV, 99 | **V1** |
| REP-05 | Review reporting | Report fake or abusive reviews. Asking someone to remove a review or offering incentives for one is banned. | FV, 99 | **V1** |
| REP-06 | Private feedback | A confidential rating to GigWura that feeds into quality scoring | UW, FV | V1.5 |
| REP-07 ⭐ | **GigWura Score with a transparent breakdown** | The score lists its components (rating, on-time delivery, response time, rehire rate, disputes) and gives tips to improve | CO Discovery Score (vs Upwork JSS and Fiverr Success Score opacity) | V1.5 |
| REP-08 | Client reputation | Freelancers see the client's hire rate, payment speed, reviews and verification | UW | V1.5 |
| REP-09 | Rehire rate / repeat clients | Shown on profiles | FV, 99 | V1.5 |
| REP-10 | Freelancer levels with published criteria | e.g. New, Rising, Established, Top Rated. Each level has public thresholds and perks such as faster clearance and a higher proposal allowance. | FV levels, UW badges, PPH CERT | V2 |
| REP-11 | Retainer review prompts | Prompts to review every 3 months on long contracts | GW | V2 |

### 6.12 Cancellations, refunds and disputes (DSP)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| DSP-01 | Published service-level rules | The freelancer must confirm the start within 24 hours. The client must approve or reject a delivery within 7 days. Rules for late delivery are defined. | PPH, FV | **V1** |
| DSP-02 ⭐ | Fair cancellation flow | Cancellation needs a reason and the other party's response. **There is no silent auto-accept that hurts the freelancer.** If one side doesn't respond, a GigWura team member reviews it. | GW (Fiverr's 48-hour auto-accept pain) | **V1** |
| DSP-03 | Refund requests with defined grounds | Grounds include non-delivery, no response for X days and quality not matching the agreed scope. Full or partial refunds. | PPH, FV | **V1** |
| DSP-04 ⭐ | **Human mediation** | Escalate to the GigWura team. Evidence comes from the Workroom log. A **published timeline** applies, e.g. a decision within 7 days. No dispute fee at launch. | UW, PPH, GU | **V1** |
| DSP-05 | Funds frozen during a dispute | Outcomes can be a full release, a full refund or a split such as 50/50 or a custom split | GU | **V1** |
| DSP-06 | Dispute outcome report | Both parties receive a written decision with the reasons | GU | V1.5 |
| DSP-07 | Formal arbitration for large contracts | Clear fee formula (e.g. the higher of GHS X or 5%, refunded to the winner). Uses a third-party arbitrator if needed. | GU, UW (Brief), FL | V2 |

### 6.13 Trust, safety and moderation (TNS)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| TNS-01 ⭐ | Off-platform detection in chat | Before a contract exists, chat detects phone numbers, **MoMo numbers**, WhatsApp links and emails. It masks them, warns that "paying off-platform loses Secure Pay protection" and logs repeat offences. | FV, PPH, UW | **V1** |
| TNS-02 | Report and block | Report a user, job, service or message, and block users | All | **V1** |
| TNS-03 ⭐ | Anti-scam education | Messages such as "GigWura will never ask for your MoMo PIN", shown in payment flows, plus scam pattern alerts (fake "wrong transfer" reversals, advance-fee job scams) | GH | **V1** |
| TNS-04 | Community guidelines | Published rules on conduct, originality, AI use, prohibited services and off-platform payments | FV, 99, UW | **V1** |
| TNS-05 | Moderation queue | Profiles, services, jobs and reported content | PPH, FV | **V1** |
| TNS-06 | Basic fraud controls | Limits on new accounts, each payout method linked to only one account, duplicate-account detection, velocity limits | FV, FL | **V1** |
| TNS-07 ⭐ | Suspensions with reasons | Every restriction states its reason and what happens to any funds held. A clear way to get remaining earnings out. | GW (Upwork and Contra pain) | **V1** |
| TNS-08 ⭐ | Warnings and an appeals process | A strike system with categories, a published appeal path and human review | GW (Fiverr has no appeal process) | V1.5 |
| TNS-09 | AI-use disclosure | The freelancer must say whether they use AI and honour a client's "no AI" request | FV, 99, UW | V1.5 |
| TNS-10 | Advanced fraud signals | Device fingerprinting and risk scoring on payouts | FV | V2 |

### 6.14 Messaging, notifications and support (MSG)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| MSG-01 | In-app messaging | Chat before and during a contract, with attachments, read receipts and unread counts | All | **V1** |
| MSG-02 | Email notifications | Choose which notifications to receive per type | All | **V1** |
| MSG-03 | SMS for critical events | One-time passwords, "payment received", "payout sent" and dispute updates, sent through a local SMS provider | GH | **V1** |
| MSG-04 ⭐ | **Human support on WhatsApp** | A support line plus an in-app help centre with simple-English answers | GH (support is weak on every platform) | **V1** |
| MSG-05 ⭐ | **WhatsApp Business notifications** | Utility templates for new proposals, milestones funded, deliveries submitted, payments released and payouts sent | GH | V1.5 (V1 stretch goal) |
| MSG-06 | Push notifications | Through the PWA or app | All | V1.5 |
| MSG-07 | Quick replies | Saved message templates | FV | V1.5 |
| MSG-08 | Inbox organisation | Labels, star, archive and filters | FV | V1.5 |
| MSG-09 ⭐ | Voice notes in chat | Fits local communication habits and helps users who prefer not to type | GH | V2 |
| MSG-10 | AI intake assistant | Answers clients' pre-sale questions while the freelancer is offline and passes over a summary | CO Co-Agent, FV Go | V3+ |

### 6.15 AI features (AI)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| AI-01 | AI job-post writer | Turns guided questions or a rough description into a structured brief (see JOB-09) | FL, UW Uma, FV Mira | V1.5 |
| AI-02 | AI profile and service writer | Drafts bio, headline and service descriptions from a CV or LinkedIn profile | CO Portfolio Magic | V1.5 |
| AI-03 | AI matching and shortlists | Ranks freelancers against a brief and explains why each fits (see DIS-12) | UW, FV, PPH | V2 |
| AI-04 | AI proposal assistant | Drafts a proposal, with limits to stop spam | UW Uma | V2 |
| AI-05 | AI pricing guidance | Shows typical GHS price ranges by category and scope, to stop both underpricing and sticker shock | GW | V2 |
| AI-06 | AI help assistant | Answers questions about fees, payouts, disputes and how-tos | PPH Phoenix | V2 |
| AI-07 | AI dispute summariser (internal) | Summarises the Workroom evidence for mediators | GW | V2 |
| AI-08 | AI contract drafting | Drafts a contract from a chat or call summary | UW (May 2026) | V3+ |
| AI-09 | Local-language support | Transcribes and translates voice notes and messages in Twi, Ga and Ewe | FV translation, GH | V3+ |

### 6.16 Freelancer business toolkit (BIZ)

> This fills the gap left when Fiverr Workspace shut down. It also keeps freelancers on GigWura even for clients they found themselves.

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| BIZ-01 | Earnings dashboard | Earnings broken down by client, month and category, with downloadable statements | FV, CO | **V1** (basic) |
| BIZ-02 ⭐ | Annual earnings and WHT report | A statement for self-assessment that lists the WHT already deducted, to claim as a GRA credit | GH | V1.5 |
| BIZ-03 | Invoices to off-platform clients | GHS invoices with tax fields and due dates, plus a **MoMo or card pay link** | CO, FV Workspace | V2 |
| BIZ-04 | Payment links | One-off or recurring links to share on WhatsApp and Instagram | CO | V2 |
| BIZ-05 | Proposal and contract builder with e-signature | For clients found off the platform | CO | V2 |
| BIZ-06 | Pro analytics | Funnel from views to inquiries to hires, and search terms | CO Pro, FV Seller Plus | V2 |
| BIZ-07 | Capacity controls | Set a maximum number of active orders and retainers, with a calendar | FV | V2 |
| BIZ-08 | Simple client CRM | Client list, notes and history | FV Workspace | V3+ |

### 6.17 Client and business tools (CLT)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| CLT-01 | Client dashboard | Active contracts, deliveries waiting for approval, payments due and retainers | All | **V1** |
| CLT-02 | Hire again | One-click rehire or a new contract with a past freelancer | FV, UW | V1.5 |
| CLT-03 | Spend reports and invoice downloads | Supports the client's own bookkeeping | FV Pro | V1.5 |
| CLT-04 | WHT certificates | For corporate clients that withhold tax (see TAX-03) | GH | V2 |
| CLT-05 | Team accounts with approvals | See ACC-11 | FV Pro | V2 |
| CLT-06 | Managed service | A GigWura account manager scopes and runs larger projects for an extra fee | FV Pro Project Management, TT Managed Delivery | V3+ |
| CLT-07 | GigWura Teams | A coordinated group (bookkeeper, VA and marketer) with one point of contact | TT Team Staffing | V3+ |
| CLT-08 | Deferred or credit terms | For verified larger businesses | FV Pro Advanced | V3+ |

### 6.18 Tax, legal and compliance (TAX)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| TAX-01 ⚖️ | Data Protection Commission registration | Register before launch. Includes the privacy policy, consent logs and handling of data-subject requests. | GH | **V1** (before launch) |
| TAX-02 | Terms and policies | Terms of Service, refund and cancellation policy, complaints channel, and the disclosures Act 772 requires | GH | **V1** |
| TAX-03 | Client entity type | Records whether the client is an individual or a company, NGO or government body. This decides who must withhold tax. | GH | **V1** |
| TAX-04 | WHT notes on invoices | Notes on invoices, plus a "client withholds tax" flag on the contract | GH | V1.5 |
| TAX-05 ⚖️⭐ | **WHT engine** | Tracks cumulative payments per client and freelancer against the GHS 2,000 threshold. Applies 7.5% in "client withholds" or "platform withholds" mode. Produces certificates and monthly remittance reports. | GH | V2 (depends on the agent vs principal decision) |
| TAX-06 | VAT on quotes and invoices | VAT-registered freelancers can add VAT, NHIL and GETFund | GH | V2 |
| TAX-07 ⚖️ | GigWura's own E-VAT invoicing | Through GRA's VSDC API, once GigWura passes the GHS 750k VAT threshold | GH | V2 (when triggered) |
| TAX-08 ⭐ | Compliance hub content | GRA deadline calendar, VAT/E-VAT checklist and SSNIT/PAYE guides. Brings in SMEs who then hire accountants. | GW | V2 |

### 6.19 Growth, monetisation and community (GRO)

| ID | Feature | What it does | Inspired by | Phase |
|---|---|---|---|---|
| GRO-01 | Launch partnerships (go-to-market, not software) | Supply from One Million Coders and Google Career Certificate graduates, ICAG, ACCA and CIMG student bodies, and universities. Demand from SME associations, chambers of commerce and Instagram/Jumia sellers. | GH, Ajira model | **V1** |
| GRO-02 | Referral programme | GHS credit or cash for both sides after the referred user's first paid contract | CO, PPH | V1.5 |
| GRO-03 | Platform coupons | Promo codes to bring in new clients | FV | V1.5 |
| GRO-04 | Blog and SEO content | Guides for SMEs and freelancers | All | V1.5 |
| GRO-05 ⭐ | Bring-your-own-client incentive | A lower fee on clients a freelancer brings to GigWura | GU (15% of fees for 8 quarters), UW Direct Contracts (0%) | V2 |
| GRO-06 | GigWura Pro subscription | Lower fees, more visibility, analytics, faster payouts and more proposals | GU, UW Freelancer Plus, CO Pro, FV Seller Plus | V2 |
| GRO-07 | Promoted services and profiles | Clearly labelled ads, allowed in **all** categories including accounting | FV Ads, PPH | V3+ |
| GRO-08 | Learning hub | Courses, templates, skill badges | FV Learn, TT | V3+ |
| GRO-09 | Community feed and showcases | Posts, challenges and "work of the week" | CO | V3+ |
| GRO-10 | Contests for creative work | Guaranteed prizes and limits on the number of entries, to reduce unpaid spec work | 99, FL | V3+ |

### 6.20 Admin and operations console (ADM)

> Users never see this, but it is essential for V1. Approval, verification, mediation and concierge are all manual at launch, and ops needs tools for them.

| ID | Feature | What it does | Phase |
|---|---|---|---|
| ADM-01 | User management | Search, view, suspend or restore users, with internal notes and a read-only view of their account | **V1** |
| ADM-02 | Verification queue | Ghana Card results, credentials (ICAG, ACCA) and business documents | **V1** |
| ADM-03 | Moderation queue | Freelancer applications, services, jobs and reports | **V1** |
| ADM-04 | Dispute tooling | Evidence timeline, decision recording, and fund release, refund or split | **V1** |
| ADM-05 | Payments operations | Secure Pay balances, releases, payouts, failed-payout retries, reconciliation with Paystack | **V1** |
| ADM-06 | Concierge pipeline | Intake of match requests, shortlisting and tracking (DIS-05) | **V1** |
| ADM-07 | Taxonomy management | Categories, subcategories, skills and tools | **V1** |
| ADM-08 | Configuration | Fee rates, auto-release days, clearance days, proposal caps and allowances | **V1** |
| ADM-09 | Admin audit log | Every admin action, with who did it and when | **V1** |
| ADM-10 | Marketplace analytics | GMV, active users, job fill rate, time to hire, repeat rate, dispute rate | V1.5 |
| ADM-11 | Role-based admin permissions | e.g. support, finance and moderation roles | V1.5 |
| ADM-12 | Campaigns and broadcasts | Email, SMS and WhatsApp campaigns to user segments | V2 |

### 6.21 Platform and UX (PLT)

| ID | Feature | What it does | Phase |
|---|---|---|---|
| PLT-01 | Mobile-first responsive web app / PWA | Tested on low and mid-range Android phones (Tecno, Infinix, Samsung A-series) | **V1** |
| PLT-02 | Low-data design | Compressed images, lazy-loaded media, small bundles, a data-saver mode | **V1** |
| PLT-03 | Simple-English copy and help centre | Clear wording in the UI; Twi and Pidgin in marketing | **V1** |
| PLT-04 | Accessibility basics | Contrast, tap-target size, screen-reader labels | **V1** |
| PLT-05 | Offline-tolerant drafts | Job posts, proposals and messages survive a dropped connection | V1.5 |
| PLT-06 | Native Android app | Needs to be validated first | V2 |
| PLT-07 | Native iOS app | — | V2 / V3 |
| PLT-08 | Full UI translation | Twi and others | V3+ |
| PLT-09 | Integrations and public API | e.g. QuickBooks, Xero, Google Drive | V3+ |

---

## 7. Category taxonomy for the three verticals

### 7.1 Accounting and finance
| Subcategory | Example services | Notes |
|---|---|---|
| Bookkeeping | Monthly bookkeeping (by transaction volume), catch-up or clean-up, bank reconciliation | Natural retainer |
| Accounting software | QuickBooks, Xero, Sage or Zoho Books setup and migration, training | |
| Tax | GRA registration, annual returns, **VAT/E-VAT setup and filing**, WHT filing, tax planning | 2026 VAT overhaul creates demand |
| Payroll | PAYE, SSNIT and Tier 2 computation and filing, payslips | Retainer |
| Financial reporting | Management accounts, financial statements, cash-flow forecasts | |
| Business plans and modelling | Loan or investor business plans, financial models, valuations | |
| Audit and assurance | Statutory audit, internal audit | **Restricted to ICAG licence holders** (VER-05) |
| Advisory | Fractional or virtual CFO, inventory and cost accounting | Possible Elite tier |

### 7.2 Digital marketing
| Subcategory | Example services | Notes |
|---|---|---|
| Social media management | Monthly handling for Instagram, TikTok, Facebook and LinkedIn; content calendars; community management | Retainer, top demand |
| Content creation | Graphics, short-form video and Reels, copywriting, product photography | |
| Paid ads | Meta, Google and TikTok ads setup and management | |
| SEO and local | Google Business Profile setup, SEO audits, website content | |
| WhatsApp and email marketing | **WhatsApp Business catalogue and broadcast setup**, email campaigns | Specific to Ghana |
| E-commerce | Shopify, WooCommerce or Jumia store setup, product listings | |
| Influencer marketing | Sourcing and managing influencers | |
| Branding and design | Logos, brand kits, flyers | |
| Analytics | Tracking setup, monthly reports | |

### 7.3 Admin and virtual assistance
| Subcategory | Example services | Notes |
|---|---|---|
| Virtual assistant (general) | Email and calendar management, research, scheduling | Retainer |
| Customer support | **Handling WhatsApp and Instagram DM orders**, enquiries | Language-sensitive |
| Data entry and spreadsheets | Data cleaning, Excel or Sheets work, inventory records | Per-unit pricing fits |
| Online shop admin | Order processing, stock updates, delivery coordination | |
| Documents | Typing, formatting, proposals, CVs | |
| Transcription | Audio or video transcription, including local languages | |
| HR admin | Recruitment support, onboarding documents | |
| Project coordination | Tracking and reporting for small teams | |

### 7.4 Example launch packages (prices to be validated)
| Package | Type | Indicative scope |
|---|---|---|
| Starter Books | Monthly | Up to 50 transactions, monthly P&L, WhatsApp check-in |
| VAT/E-VAT Ready | One-off | Registration check, E-VAT invoicing setup, first-return walkthrough |
| Insta Growth | Monthly | 12 posts, 8 stories, a monthly report |
| Ads Launch | One-off | Meta ads account setup, 2 campaigns, a 2-week optimisation |
| Shop Assistant VA | Monthly | Daily order handling on WhatsApp, 5 days a week |

---

## 8. Monetisation and fee model options

### 8.1 Competitor reference
| Platform | Freelancer pays | Client pays | Paying to apply? |
|---|---|---|---|
| Upwork | 0–15% (about 10%) | 5% plus $0.99–$14.99 contract fee | Yes (Connects at $0.15 each) |
| Freelancer.com | 10% or $5 minimum | 3% or $3 | Bid allowance; memberships |
| Fiverr | 20% | 5.5% plus $3.50 on orders under $200 | No (sellers list Gigs) |
| Guru | 5–9% by plan | 2.9% | Yes (bids) |
| PPH | 20%, then 7.5%, then 3.5% (per buyer) | £0.60 plus 10% | Yes (credits) |
| Contra | 0% commission; flat $15 or $29 on the free plan | Processor fees | No |
| Toptal | 0% (markup) | Blended rate plus $79/month | No (vetting instead) |
| 99designs | 5%, 10% or 15% plus a 20% introduction fee | 5% | No |

### 8.2 Options for GigWura
| Option | Structure | Pros | Cons |
|---|---|---|---|
| **A. Fee that falls per client (recommended for launch)** | Freelancer pays **about 10%** up to a lifetime threshold with each client (e.g. GHS 5,000), then **about 5%**. Client pays a **small processing fee of about 2–3%**, which covers Paystack's 1.95%. | Simple and transparent. Rewards keeping long retainers on GigWura (reduces leakage). Proven by PPH and Upwork. | Needs clear communication of the threshold |
| B. Flat on both sides | e.g. 5% freelancer plus 5% client | Very simple | Gives less reason to keep long relationships on the platform |
| C. Commission-free plus subscription | 0% commission; revenue from a Pro subscription | Strong marketing | Little revenue before scale; Contra-style backlash if fees creep in |
| D. Membership tiers lower the fee | Guru-style 9% down to 5% with paid plans | Recurring revenue | A form of paying to compete; bad for newcomers early on |

**Recommendation:**
- **Launch with Option A.** No paying to apply, no minimum fee, and no fees on tips.
- Add the GigWura Pro subscription in **V2** as an optional extra that lowers the fee and boosts visibility.
- Consider clearly labelled promoted listings in **V3+**.
- Always show the fee as one line: "**GigWura fee**".

### 8.3 What a freelancer nets on a GHS 1,000 job (illustrative)
| Route | Approximate net to MoMo | Why |
|---|---|---|
| Fiverr → Payoneer → bank → MoMo | about GHS 760–780 | 20% commission, $1–$3 withdrawal fee, about 2% FX, plus the bank-to-MoMo hop |
| Upwork → Payoneer → bank → MoMo | about GHS 850–870 | About 10% fee, FX spread, transfer fees, 5-day hold |
| PPH (new buyer, under £250) | about GHS 750 | 20% fee, 2.5% FX, $3 Payoneer fee, 14-day clearance |
| **GigWura (Option A)** | **about GHS 900** | About 10% fee, **free MoMo payout**, no FX, short clearance |

*These figures are rough estimates for positioning, not exact calculations.*

---

## 9. Anti-patterns to avoid

| # | Anti-pattern | Seen at | GigWura stance |
|---|---|---|---|
| 1 | Paying to apply (Connects, bids, credits that are lost on ghost jobs) | UW, FL, GU, PPH | Free proposals with an allowance and a per-job cap |
| 2 | Fee stacking and hidden fees (buyer fee plus small-order fee plus fee on tips plus withdrawal fee plus FX) | FV, FL, PPH | One visible fee; free MoMo payouts |
| 3 | Punitive minimum fees ($5 on a $15 job) | FL, PPH | No fixed minimum per transaction |
| 4 | Long clearance (14+ days) and paying for early payout | FV, PPH, 99 | Short default; faster clearance as trust grows, at no cost |
| 5 | Opaque ranking and scores (JSS, Success Score, CERT, "shadow bans") | UW, FV, PPH | GigWura Score with its breakdown and tips to improve |
| 6 | Suspensions and frozen funds with no reason or appeal | UW, FV, CO | Reasons, appeals and a clear path for releasing funds |
| 7 | Silent auto-accept of cancellations, and penalties that go only one way | FV | Responses required; a human reviews if one side is silent |
| 8 | Paid verification badges ("pay to be trusted") | FL ($99), FV fee | Verification is free |
| 9 | No vetting, which lets scams and spam in | GU, FL | Hand approval and Ghana Card verification |
| 10 | Bid spam and bot proposals | FL | Caps, spam detection, relevance sorting |
| 11 | Invasive screenshot tracking as the condition for payment protection | UW | Simple timesheets with client approval |
| 12 | Unpaid test work and spec work | TT, 99 | The Elite test project is paid; contests are V3+ only, with guarantees |
| 13 | "0% commission" marketing that doesn't match the real fees | CO | Never market a fee claim that isn't literally true |
| 14 | Opaque markup on blended invoices | TT | The fee is always itemised |
| 15 | Silent subscription auto-renewals | TT, FV | Renewal reminders; easy cancel or pause |
| 16 | Deleting users' content when products change | UW (Specialized Profiles) | Migrate content and give notice |
| 17 | Dormant-balance and inactivity fees | PPH, FL | None |
| 18 | No working mobile experience | PPH | Mobile-first PWA |
| 19 | Banning ads or support for "regulated" categories such as accounting | FV | Accounting is a core category, with credential checks |
| 20 | Pricing only in USD and paying out through Payoneer or PayPal | All 8 | GHS and MoMo native |

---

## 10. Phased roadmap summary

### V1: the absolute core (launch)
**What V1 must prove:**
- Ghanaian SMEs will hire verified local freelancers in the three categories.
- Freelancers will get paid safely to MoMo, quickly.
- Retainers work.

| Area | V1 features |
|---|---|
| Accounts | ACC-01 to ACC-08: phone or email signup, two modes, onboarding, OTP, 2FA on money actions, **freelancer hand-approval**, client business profile, data rights |
| Verification | VER-01 **Ghana Card biometric**, VER-02 Verified badge, VER-03 client phone and payment verification, VER-04 ICAG and ACCA badges (manual), VER-05 restricted categories |
| Profiles | PRO-01 to PRO-08: core profile, languages spoken, GHS rates, tools, portfolio, experience, work history, availability |
| Services | SRV-01 to SRV-07: listings, 3 tiers, **monthly packages**, requirements form, quote requests, custom offers, moderation |
| Jobs | JOB-01 to JOB-08: posting, contract type, templates, visibility, invites, location and language, moderation, proposal cap |
| Discovery | DIS-01 to DIS-05: categories, search, core filters, transparent sort, **concierge hiring (manual)** |
| Proposals | PRP-01 to PRP-06: submit, **free with allowance**, fee preview, client management, edit or withdraw, chat interview |
| Contracts | CON-01 to CON-07: offers, **milestones (50/50 default)**, **monthly retainers**, delivery and approval with auto-approve, end contract, activity log, standard terms |
| Workroom | WRK-01, WRK-02 |
| Payments | PAY-01 to PAY-10: **MoMo-first checkout**, **Secure Pay via PSP**, GHS wallet, **MoMo and bank payouts**, short clearance, wallet-limit handling, async states, receipts, fee transparency, refunds |
| Reviews | REP-01 to REP-05: two-way, double-blind, multi-dimension, reply, reporting |
| Disputes | DSP-01 to DSP-05: service-level rules, fair cancellation, refunds, **human mediation**, fund freeze and split |
| Trust and safety | TNS-01 to TNS-07: off-platform detection, report and block, anti-scam education, guidelines, moderation, basic fraud controls, suspensions with reasons |
| Messaging and support | MSG-01 to MSG-04: chat, email, SMS, **WhatsApp human support** |
| Business and client tools | BIZ-01 earnings dashboard, CLT-01 client dashboard |
| Compliance | TAX-01 DPC registration, TAX-02 terms and policies, TAX-03 entity type |
| Growth | GRO-01 launch partnerships |
| Admin | ADM-01 to ADM-09 |
| Platform | PLT-01 to PLT-04 |

### V1.5: fast follow (about 1–3 months after launch)
- **Smarter onboarding:** AI job-post writer (JOB-09, AI-01), AI profile writer (AI-02), LinkedIn or CV import (ACC-09).
- **Notifications:** WhatsApp notifications (MSG-05), push (MSG-06), quick replies and inbox tools (MSG-07, MSG-08).
- **Discovery:**
  - Favourites, saved searches and alerts, recommendations (DIS-06 to DIS-09).
  - New-freelancer boost and SEO pages (DIS-10, DIS-11).
  - Relevance sorting and spam detection for proposals (PRP-07, PRP-08).
- **Reputation:** GigWura Score with its breakdown, private feedback, client reputation, rehire rate (REP-06 to REP-09).
- **Contract workflow:**
  - Change requests, share a draft, extensions, tips (CON-08 to CON-11).
  - Retainer checklists (WRK-03).
- **Payments:** clearance that shortens with trust, auto-payouts, AutoFund by card, spend reports (PAY-05, PAY-11 to PAY-13).
- **Trust:**
  - Registered Business badge, digital certification badges, Verified Projects, GhanaPost GPS address (VER-06 to VER-09).
  - Warnings and appeals, AI disclosure (TNS-08, TNS-09).
- **Freelancer tools:** case studies, share cards, stats, response time (PRO-09 to PRO-12); add-ons, FAQs, service templates (SRV-08 to SRV-10).
- **Tax:** annual earnings and WHT report (BIZ-02), WHT notes on invoices (TAX-04).
- **Client tools:** rehire, spend reports (CLT-02, CLT-03).
- **Growth:** referrals, coupons, content (GRO-02 to GRO-04).
- **Admin and platform:** analytics, admin roles (ADM-10, ADM-11), offline drafts (PLT-05).

### V2: growth (once liquidity is proven)
- **GigWura Elite vetted tier** (VER-11), skills assessments (VER-10), **AI matching and shortlists** (DIS-12, AI-03).
- **New contract and pricing types:** hourly contracts with timesheets (CON-12), per-unit pricing (CON-13), direct contracts (CON-15), NDAs (CON-14, JOB-13).
- **Agencies and teams:** agency accounts and client teams (ACC-10, ACC-11, CLT-05).
- **Freelancer business toolkit:** invoices, payment links and contracts for off-platform clients (BIZ-03 to BIZ-07).
- **Full tax handling:** WHT engine and certificates (TAX-05, CLT-04), VAT on invoices, E-VAT (TAX-06, TAX-07), compliance hub (TAX-08).
- **Collaboration:** tasks, visual annotation, calls, document vault (WRK-04 to WRK-07), voice notes (MSG-09), consultations (SRV-11).
- **Monetisation:** GigWura Pro subscription (GRO-06), bring-your-own-client incentive (GRO-05), featured jobs (JOB-12).
- **Diaspora clients:** accounts and payments (ACC-12, PAY-15); split fee (PAY-14); second payment rail (PAY-16).
- **Formal arbitration** (DSP-07), advanced fraud signals (TNS-10), levels (REP-10).
- **Native Android app** (PLT-06).

### V3+: later or ambitious
- **Managed services:** managed service, GigWura Teams, credit terms (CLT-06 to CLT-08); trial guarantee (CON-16).
- **Advanced AI:** AI intake agent, AI contract drafting, local-language AI (MSG-10, AI-08, AI-09).
- **Freelancer presence:** personal portfolio sites (PRO-15), client CRM (BIZ-08).
- **Ecosystem:** promoted listings, learning hub, community feed, contests (GRO-07 to GRO-10).
- **Commerce:** cross-freelancer bundles (SRV-12), polls (WRK-08).
- **Payments and platform:** USD wallets (PAY-17), iOS app, full translation, public API (PLT-07 to PLT-09).

---

## 11. Open questions and items to verify before build

### 11.1 Legal and regulatory (blocks V1)
- [ ] **Act 987:** confirm that the Secure Pay structure (PSP-held funds, per-milestone funding, delayed or manual settlement) does not require GigWura to hold its own BoG licence. Decide whether to use the word "escrow".
- [ ] **Paystack Ghana:** check approval for manual or delayed subaccount settlement, maximum hold periods, and whether long holds trigger reviews. Confirm marketplace onboarding requirements.
- [ ] **L.I. 2523:** confirm the chosen KYC vendor (Smile ID, Dojah or Youverify) or NIA IVSP route is compliant. Get verification fees and onboarding steps.
- [ ] **Tax counsel:** decide whether GigWura is the agent or the principal (merchant of record). This drives the WHT and VAT obligations, and whether 7.5% WHT applies to GigWura's own commission.
- [ ] **Data Protection Commission** registration and the fee tier.
- [ ] **FX rules:** what is allowed when showing USD to diaspora or foreign clients.

### 11.2 Product decisions to make in scoping
- [ ] Fee model: Option A rates, thresholds and the client processing fee (Section 8).
- [ ] Hand approval for all freelancers, or approval plus a probation period?
- [ ] Size of the proposal allowance and the per-job cap.
- [ ] Auto-approval window (5 or 7 days) and default clearance (e.g. 3 days).
- [ ] Retainer billing: does the client fund each cycle manually at V1, or is it auto-charged by card?
- [ ] WhatsApp Business API in V1, or in V1.5?
- [ ] Launch geography (Accra plus Kumasi first?) and the order of categories to launch.
- [ ] Whether to call the vetted tier "Elite", "Pro" or something else (avoid confusion with the "GigWura Pro" subscription).

### 11.3 Market validation
- [ ] 20–30 interviews with SMEs and freelancers to get **real GHS rate cards**, see how people pay today and test willingness to use Secure Pay.
- [ ] Supply seeding plan (One Million Coders, ICAG and ACCA students, CIMG) and demand seeding plan (Instagram and WhatsApp sellers, SME associations).
- [ ] Look at **ChaleGig** and any other new local entrants.
- [ ] Check whether the MTN MoMo-to-bank fee (0.75%, suspended by BoG) is reinstated.

---

## 12. Appendices

### Appendix A: Useful mechanics and numbers from competitors
| Mechanic | Platform | Detail |
|---|---|---|
| Auto-complete after delivery | Fiverr | 3 days (8 for milestones); review can be extended 5 days at a time |
| Auto-release of Offers | PPH | 7 days after delivery |
| Clearance that shortens with trust | PPH | 14 days standard, 7 days with recent income of £2k–£6k, 3 days above £6k |
| Clearance | Fiverr | 14 days, or 7 for Seller Plus, Top Rated and Pro; Early Payout costs 1% |
| Seller level criteria | Fiverr | Level 1: 5 orders, $400 earned, 4.4 rating, 80% response rate. Level 2: 20 orders, $2k, 4.6, 90%. Top Rated: 40 orders, $10k, 4.7, plus manual review. |
| Response-rate definition | Fiverr | Share of first messages answered within 24 hours, over the last 90 days |
| Requirements | Fiverr | Delivery clock starts only after requirements are submitted; auto-cancel after 14 days |
| Milestones | Fiverr | 2 to 5 milestones, each at least $50, base at least $100, paid as you go |
| Double-blind reviews | PPH | Published when both submit, or after 60 days |
| Arbitration fee | Guru | The higher of $25 or 5% of the escrow amount; balances of $50 or less are split 50/50 |
| Dispute stages | Freelancer.com | 4 stages, with a fee of $5 or 5% refunded to the winner |
| Proposal sorting | PPH | Recommended, Low Relevance, Everything else |
| Screening funnel | Toptal | Cumulative pass rates: language 26.4%, skills test 7.4%, live interview 3.6%, test project 3.2%, ongoing 3% |
| Matching speed | Toptal | Candidates within 24 hours, hire within about 48 hours, 2-week no-risk trial |
| Contest timing | 99designs | Qualifying round 4 days, final round 3 days (up to 6 finalists), winner chosen within 14 days, money-back guarantee within 60 days |
| Discovery score inputs | Contra | Community, profile quality, availability, ratings, earnings, response time, badges, Pro loyalty |
| Referral share | Guru | 15% of fees on a referred employer's transactions for 8 quarters |
| Mira AI | Fiverr | Search windows of 2, 4 or 12 hours, up to 3 recommendations; budgets under $500 are not broadcast |

### Appendix B: Research caveats
- **Some sites blocked direct fetches**, so their figures came from indexed help pages, press mirrors and third-party guides. Items that could not be verified were marked in the raw research.
  - Upwork, Fiverr and Guru blocked automated fetches.
  - Fiverr was read through its public help-centre API.
- **Fee details change often.** For example, Upwork moved to a variable fee in May 2025, Fiverr changed its buyer fee, and 99designs moved to Hyperwallet in Feb 2026. **Re-check before publishing any comparison marketing.**
- **Rates in GHS and local business norms are weakly sourced.** Treat them as hypotheses.

### Appendix C: Key sources
**Competitors**
- **Upwork:** [fee calculator](https://www.upwork.com/tools/upwork-fee-calculator) · [talent badges](https://www.upwork.com/resources/talent-badges-explained) · [client marketplace fee](https://support.upwork.com/hc/en-us/articles/4660220468499) · [Spring 2026 release](https://finviz.com/news/350756/upwork-updates-spring-2026-ai-powered-innovations-to-help-small-businesses-get-ambitious-work-done) · [Lifted](https://www.upwork.com/blog/introducing-lifted-an-upwork-company)
- **Freelancer.com:** [fees and charges](https://www.freelancer.com/feesandcharges) · [membership](https://www.freelancer.com/membership) · [dispute resolution](https://www.freelancer.com/support/Payments/dispute-resolution-service-32237) · [guaranteed contests](https://www.freelancer.com/support/contest/what-is-a-guaranteed-contest-1475)
- **Fiverr:** [seller levels](https://help.fiverr.com/hc/en-us/articles/360010560118) · [buyer service fee](https://help.fiverr.com/hc/en-us/articles/360050216133) · [Mira](https://help.fiverr.com/hc/en-us/articles/48756531483537-Finding-talent-with-Mira) · [milestones](https://help.fiverr.com/hc/en-us/articles/360010560178) · [Fiverr Ads](https://help.fiverr.com/hc/en-us/articles/360017729338) · [Q2 2026 6-K](https://www.sec.gov/Archives/edgar/data/0001762301/000117891326003624/exhibit_99-1.htm)
- **Guru:** [handling fees](https://www.guru.com/help/employer/handling-fees/) · [WorkRoom](https://www.guru.com/help/freelancer/workroom-tools-freelancer/) · [arbitration](https://www.guru.com/help/freelancer/arbitration) · [HireInSouth Guru pricing 2026](https://www.hireinsouth.com/post/guru-pricing)
- **PeoplePerHour:** [Terms (Oct 2026)](https://www.peopleperhour.com/static/terms) · [how it works](https://www.peopleperhour.com/how-it-works) · [CERT](https://www.peopleperhour.com/discover/guides/understanding-cert-as-a-freelancer/) · [Phoenix](https://www.peopleperhour.com/phoenix)
- **Contra:** [pricing](https://contra.com/pricing) · [fees for independents](https://help.contra.com/en/articles/12642699-fees-on-contra-for-independents) · [Discovery score](https://help.contra.com/en/articles/11899394-how-contra-s-discovery-score-works.md) · [payment links](https://help.contra.com/en/articles/13655628-payment-links.md) · [disputes](https://help.contra.com/en/articles/9322969-contra-s-dispute-process.md)
- **Toptal:** [Top 3%](https://www.toptal.com/top-3-percent) · [FAQ](https://www.toptal.com/faq) · [Finance](https://www.toptal.com/finance) · [Support & Operations](https://www.toptal.com/support-and-operations) · [TopTracker](https://www.toptal.com/tracker)
- **99designs:** [pricing](https://99designs.com/pricing) · [designer levels](https://support.99designs.com/hc/en-us/articles/360022097311) · [contest flow](https://support.99designs.com/hc/en-us/articles/204109459) · [payouts via Hyperwallet](https://support.99designs.com/hc/en-us/articles/43258514355604)

**Ghana context**
- **Payments:** [Paystack Ghana fees](https://support.paystack.com/hc/en-us/articles/360009881920) · [Paystack transfers](https://support.paystack.com/en/articles/2130370) · [Paystack multi-split](https://paystack.com/blog/product/multisplits) · [Act 987](https://ghalii.org/akn/gh/act/2019/987) · [MoMo 2025 volumes](https://citinewsroom.com/2026/01/mobile-money-transactions-hit-gh%C2%A2518-4bn-in-december-2025-bog/) · [MoMo limits](https://www.graphic.com.gh/business/business-news/see-the-new-momo-balance-transaction-limits-effective-march-1.html) · [E-Levy repeal](https://gna.org.gh/2025/03/parliament-abolishes-e-levy-returns-gh2-billion-to-ghanaians/) · [PayPal status](https://ghanaiantimes.com.gh/govt-reopens-engagement-with-paypal-to-restore-full-access-of-service-to-ghanaian-users-sam-george)
- **Identity and data:** [L.I. 2523 biometric verification](https://www.afriwise.com/blog/ghana-moves-to-biometric-verification-of-the-ghana-card-what-the-new-regulations-mean-for-your-organisation) · [Smile ID Ghana](https://usesmileid.com/countries/ghana) · [Dojah Ghana Card](https://docs.dojah.io/api-reference/individual-verification/ghana/ghana-card.md) · [Data Protection Commission](https://dataprotection.org.gh/registration/)
- **Tax:** [WHT (PwC)](https://taxsummaries.pwc.com/ghana/corporate/withholding-taxes) · [VAT 2026 changes (PwC)](https://taxsummaries.pwc.com/ghana/corporate/significant-developments) · [E-VAT](https://www.fonoa.com/resources/blog/ghana-e-vat-e-invoicing-2026) · [RTVAT on cross-border digital services](https://gna.org.gh/2026/10/digital-vat-system-will-not-impose-additional-tax-gra/)
- **Market:** [DataReportal Digital 2026 Ghana](https://datareportal.com/reports/digital-2026-ghana) · [IBES 2024 (business landscape)](https://www.graphic.com.gh/business/business-news/ghanas-business-landscape-expands-but-growth-remains-uneven-2024-ibes-report.html) · [CSA cybercrime 2025](https://citinewsroom.com/2025/10/gh%C2%A219m-lost-to-cybercrime-in-nine-months-csa/) · [ICAG member services](https://www.icagh.org/member-services/)

---

*End of document. Next steps: scope V1 against Section 10, settle the open decisions in Section 11.2, and start the legal and payments checks in Section 11.1 in parallel with design.*
