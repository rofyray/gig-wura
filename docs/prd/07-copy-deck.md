# 07 · Copy Deck: GigWura V1

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
>
> - **This file is the source of truth for every user-facing string in V1.** Lanes copy these keys into `apps/web/messages/en-GH.json` and never invent copy inline (00 §1 rule 5).
> - **Missing strings:** use a `TODO_COPY.` placeholder key and flag it to the Lead.
> - **New copy:** write it with the `curate-with-taste` skill, following the voice rules in §1.

---

## 1. Voice and tone

### 1.1 Who we are talking to
- **Clients:** business owners in Ghana, many of them selling on Instagram, WhatsApp and TikTok, who pay with MoMo and are short on time. They want to know three things fast: who is this person, is my money safe, what happens next.
- **Freelancers:** Ghanaian accountants, marketers and assistants who want serious clients and to be paid properly. They want respect, clear rules and money in their MoMo.

### 1.2 How we sound
- **Plain and warm.** Short sentences. Everyday words. Talk like a capable friend who runs a business, not like a bank.
- **Specific.** Say the amount, the date and the next step. "GH₵ 1,350.00 is on its way to your MTN MoMo" beats "Your payout is being processed".
- **Calm about money.** No hype, no alarm. State what happened and what the person can do.
- **Ghana-first, quietly.** Cedis, MoMo, regions and Ghanaian names in examples. No forced slang or Pidgin in the product UI. Marketing pages can carry a little more local colour.
- **Fair to both sides.** Never make the client sound like a target or the freelancer like a risk.

### 1.3 Do and don't

| Do | Don't |
|---|---|
| "Pay for the first milestone. Your money stays in SecurePay until you approve the work." | "Your funds are held in escrow." (We never use that word. See D-017.) |
| "Approve by 14 Nov, or we'll approve it for you." | "Failure to respond will result in automatic approval." |
| "We couldn't reach MTN. Try again in a minute." | "Error 502: upstream gateway timeout." |
| "Add a clear photo of your face. Clients hire people, not logos." | "Invalid avatar." |
| "You have 12 proposals left this month." | "Proposal quota: 18/30 consumed." |
| "Refunds can take up to 10 working days to reach you." | "Refunds are instant." (They aren't.) |

### 1.4 Fixed terms (use exactly)

| Term | Meaning | Notes |
|---|---|---|
| **GigWura** | The product | One word, capital G and W |
| **SecurePay** | Our payment protection | One word, capital S and P. Never "escrow". |
| **Workroom** | The space for one contract | Capital W |
| **milestone** | A funded piece of a one-off contract | lowercase in sentences |
| **monthly retainer** | A contract that repeats every month | |
| **cycle** | One month of a retainer | "Cycle 3 (1 Dec to 31 Dec)" |
| **GigWura fee** | Our percentage cut from the freelancer's earnings | Always "GigWura fee ({feePercent}%)" |
| **payment processing** | The pass-through card or MoMo cost the client pays | Always "Payment processing ({processingPercent}%)" |
| **MoMo** | Mobile money | Name the network when we know it: MTN MoMo, Telecel Cash, AT Money |
| **Ghana Card** | National ID | Capital G and C |
| **client** / **freelancer** | The two sides | We don't say buyer, seller, employer or vendor |

### 1.5 Formatting rules
- **Buttons and headings:** sentence case. "Post a job", not "Post A Job".
- **Money:** `GH₵ 1,250.00`. Always two decimals in money UI. Marketing can use `GH₵ 1,250`. The `{amount}` param is pre-formatted by `formatGHS()`.
- **Dates:** `12 Nov 2026`. Use `Today` or `Tomorrow` where it helps.
- **Times:** `3:45 pm GMT`. Ghana has no daylight saving, so GMT is always right.
- **Phone numbers:** display as `024 123 4567`. Store as E.164.
- **Numbers:** spell out one to nine in prose ("three days"). Use digits in UI counters and tables.
- **Punctuation:** no exclamation marks except in a real celebration (first payout, first hire). Never use more than one. No em dashes.
- **Emoji:** none in the product UI. Marketing and social only.

### 1.6 ICU MessageFormat conventions
- Params use camelCase in braces: `{name}`, `{amount}`, `{date}`, `{count}`.
- Plurals: `{count, plural, one {# proposal} other {# proposals}}`.
- Select: `{network, select, MTN {MTN MoMo} VOD {Telecel Cash} ATL {AT Money} other {mobile money}}`.
- Rich text uses tags the component maps: `<link>Read our refund policy</link>`, `<b>…</b>`.
- Keys follow `area.screen.element`, for example `wallet.withdraw.cta`. Shared pieces live under `common.*`.

---

## 2. Common

### 2.1 Buttons and actions (`common.action.*`)
| key | copy | notes |
|---|---|---|
| common.action.continue | Continue | |
| common.action.back | Back | |
| common.action.save | Save | |
| common.action.saveDraft | Save draft | |
| common.action.cancel | Cancel | |
| common.action.close | Close | |
| common.action.done | Done | |
| common.action.edit | Edit | |
| common.action.delete | Delete | |
| common.action.remove | Remove | |
| common.action.submit | Submit | |
| common.action.send | Send | |
| common.action.confirm | Confirm | |
| common.action.tryAgain | Try again | |
| common.action.learnMore | Learn more | |
| common.action.viewAll | View all | |
| common.action.showMore | Show more | |
| common.action.showLess | Show less | |
| common.action.upload | Upload | |
| common.action.replace | Replace | |
| common.action.copyLink | Copy link | |
| common.action.copied | Copied | toast |
| common.action.share | Share | |
| common.action.shareWhatsApp | Share on WhatsApp | |
| common.action.message | Message | |
| common.action.report | Report | |
| common.action.block | Block | |
| common.action.unblock | Unblock | |
| common.action.signIn | Sign in | |
| common.action.signUp | Join GigWura | |
| common.action.signOut | Sign out | |
| common.action.getHelp | Get help on WhatsApp | opens `wa.me/{SUPPORT_WHATSAPP_NUMBER}` |

### 2.2 General labels (`common.label.*`)
| key | copy | notes |
|---|---|---|
| common.label.optional | Optional | |
| common.label.required | Required | |
| common.label.or | or | |
| common.label.new | New | |
| common.label.verified | Verified | badge |
| common.label.loading | Loading | screen reader text for skeletons |
| common.label.saving | Saving… | |
| common.label.saved | Saved | |
| common.label.today | Today | |
| common.label.tomorrow | Tomorrow | |
| common.label.yesterday | Yesterday | |
| common.label.daysLeft | {count, plural, one {# day left} other {# days left}} | |
| common.label.hoursLeft | {count, plural, one {# hour left} other {# hours left}} | |
| common.label.from | From {amount} | prices |
| common.label.perMonth | {amount} a month | |
| common.label.deliveryDays | {count, plural, one {# day delivery} other {# days delivery}} | |
| common.label.revisions | {count, plural, =0 {No revisions} one {# revision} other {# revisions}} | |
| common.label.rating | {rating} ({count, plural, one {# review} other {# reviews}}) | e.g. 4.8 (23 reviews) |
| common.label.noReviewsYet | No reviews yet | |
| common.label.memberSince | On GigWura since {date} | |
| common.label.basedIn | Based in {city}, {region} | city optional, fall back to region |
| common.label.respondsIn | Usually replies within {duration} | |
| common.label.you | You | |

### 2.3 Regions (`common.region.*`)
| key | copy |
|---|---|
| common.region.greater-accra | Greater Accra |
| common.region.ashanti | Ashanti |
| common.region.western | Western |
| common.region.western-north | Western North |
| common.region.central | Central |
| common.region.eastern | Eastern |
| common.region.volta | Volta |
| common.region.oti | Oti |
| common.region.northern | Northern |
| common.region.savannah | Savannah |
| common.region.north-east | North East |
| common.region.upper-east | Upper East |
| common.region.upper-west | Upper West |
| common.region.bono | Bono |
| common.region.bono-east | Bono East |
| common.region.ahafo | Ahafo |

### 2.4 Languages (`common.language.*`) and levels
| key | copy |
|---|---|
| common.language.en | English |
| common.language.tw | Twi |
| common.language.fat | Fante |
| common.language.gaa | Ga |
| common.language.ee | Ewe |
| common.language.dag | Dagbani |
| common.language.ha | Hausa |
| common.language.nzi | Nzema |
| common.language.fr | French |
| common.language.other | Other |
| common.languageLevel.basic | Basic |
| common.languageLevel.conversational | Conversational |
| common.languageLevel.fluent | Fluent |
| common.languageLevel.native | Native |

### 2.5 Networks and payout types
| key | copy |
|---|---|
| common.network.MTN | MTN MoMo |
| common.network.VOD | Telecel Cash |
| common.network.ATL | AT Money |
| common.payoutType.mobile_money | Mobile money |
| common.payoutType.bank | Bank account |

### 2.6 Badges (`common.badge.*`)
| key | copy | notes (tooltip key = `.hint`) |
|---|---|---|
| common.badge.verified_id | ID verified | hint: Ghana Card checked with a live selfie |
| common.badge.icag_member | ICAG member | hint: Membership checked by the GigWura team |
| common.badge.icag_practising | ICAG practising licence | hint: Licensed to sign statutory audits |
| common.badge.acca | ACCA | hint: Membership checked on the ACCA register |
| common.badge.cima | CIMA | hint: Membership checked by the GigWura team |
| common.badge.citg | CITG | hint: Chartered Institute of Taxation, Ghana |
| common.badge.cimg | CIMG | hint: Chartered Institute of Marketing, Ghana |

### 2.7 Statuses users see (`status.*`)
Short labels for chips. The `.hint` variants are one-line explanations for tooltips and empty states.

**Milestone and cycle** (`status.milestone.*`)
| key | copy | hint |
|---|---|---|
| status.milestone.scheduled | Coming up | Opens after the current milestone is done |
| status.milestone.awaiting_funding | Waiting for payment | The client pays to start this part |
| status.milestone.funding_pending | Confirming payment | Usually takes a minute or two |
| status.milestone.funded | In progress | Paid into SecurePay. Work can start. |
| status.milestone.submitted | Delivered | Waiting for the client to review |
| status.milestone.revision_requested | Revision requested | The freelancer is making changes |
| status.milestone.approved | Approved | |
| status.milestone.released | Paid | Released to the freelancer |
| status.milestone.in_dispute | In dispute | The GigWura team is reviewing |
| status.milestone.refunded | Refunded | |
| status.milestone.partially_refunded | Part refunded | |
| status.milestone.cancelled | Cancelled | |

**Contract** (`status.contract.*`)
| key | copy |
|---|---|
| status.contract.awaiting_requirements | Waiting for details |
| status.contract.active | Active |
| status.contract.paused | Paused |
| status.contract.in_dispute | In dispute |
| status.contract.completed | Completed |
| status.contract.cancelled | Cancelled |
| status.contract.ended | Ended |

**Payout** (`status.payout.*`)
| key | copy | hint |
|---|---|---|
| status.payout.queued | Queued | Getting ready to send |
| status.payout.processing | Sending | On its way to your account |
| status.payout.success | Sent | |
| status.payout.failed | Didn't go through | We'll try again, or you can check your payout details |
| status.payout.reversed | Returned | The money came back to your available balance |
| status.payout.on_hold | On hold | See the reason below |

**Proposal** (`status.proposal.*`)
| key | copy |
|---|---|
| status.proposal.submitted | Sent |
| status.proposal.shortlisted | Shortlisted |
| status.proposal.declined | Not selected |
| status.proposal.withdrawn | Withdrawn |
| status.proposal.hired | Hired |
| status.proposal.closed | Job closed |

**Job** (`status.job.*`)
| key | copy |
|---|---|
| status.job.draft | Draft |
| status.job.pending_review | Being reviewed |
| status.job.open | Open |
| status.job.closed | Closed |
| status.job.filled | Hired |
| status.job.cancelled | Cancelled |
| status.job.rejected | Not approved |

**Service** (`status.service.*`)
| key | copy |
|---|---|
| status.service.draft | Draft |
| status.service.pending_review | Being reviewed |
| status.service.published | Live |
| status.service.changes_requested | Needs changes |
| status.service.paused | Paused |
| status.service.archived | Archived |

**Application** (`status.application.*`)
| key | copy |
|---|---|
| status.application.draft | Not submitted |
| status.application.submitted | Under review |
| status.application.approved | Approved |
| status.application.changes_requested | Needs changes |
| status.application.rejected | Not approved |

**KYC** (`status.kyc.*`)
| key | copy |
|---|---|
| status.kyc.none | Not started |
| status.kyc.initiated | Started |
| status.kyc.pending | Checking |
| status.kyc.verified | Verified |
| status.kyc.failed | Not verified |
| status.kyc.manual_review | Being reviewed |
| status.kyc.expired | Expired |

**Request** (`status.request.*`)
| key | copy |
|---|---|
| status.request.open | Waiting for a reply |
| status.request.accepted | Accepted |
| status.request.declined | Declined |
| status.request.escalated | With the GigWura team |
| status.request.withdrawn | Withdrawn |
| status.request.resolved | Resolved |

**Dispute** (`status.dispute.*`)
| key | copy |
|---|---|
| status.dispute.open | Opened |
| status.dispute.awaiting_response | Waiting for a response |
| status.dispute.under_review | Under review |
| status.dispute.decided | Decided |
| status.dispute.closed | Closed |

**Offer** (`status.offer.*`)
| key | copy |
|---|---|
| status.offer.sent | Waiting for a reply |
| status.offer.accepted | Accepted |
| status.offer.declined | Declined |
| status.offer.withdrawn | Withdrawn |
| status.offer.expired | Expired |

**Payment and refund** (`status.payment.*`, `status.refund.*`)
| key | copy |
|---|---|
| status.payment.initialized | Started |
| status.payment.pending | Confirming |
| status.payment.success | Paid |
| status.payment.failed | Failed |
| status.payment.abandoned | Not completed |
| status.payment.reversed | Reversed |
| status.refund.queued | Refund started |
| status.refund.pending | Refund started |
| status.refund.processing | Refund on its way |
| status.refund.processed | Refunded |
| status.refund.needs_attention | Refund needs attention |
| status.refund.failed | Refund didn't go through |

---

## 3. Navigation (`nav.*`)

| key | copy | notes |
|---|---|---|
| nav.brand | GigWura | |
| nav.findTalent | Find talent | |
| nav.findWork | Find work | |
| nav.howItWorks | How it works | |
| nav.securepay | SecurePay | |
| nav.dashboard | Dashboard | |
| nav.messages | Messages | |
| nav.workroom | Workroom | |
| nav.contracts | Contracts | |
| nav.jobs | My jobs | client |
| nav.postJob | Post a job | client |
| nav.proposals | My proposals | freelancer |
| nav.services | My services | freelancer |
| nav.wallet | Wallet | freelancer |
| nav.payments | Payments | client |
| nav.profile | Profile | |
| nav.settings | Settings | |
| nav.notifications | Notifications | |
| nav.help | Help | |
| nav.switchToClient | Switch to hiring | |
| nav.tab.home | Home | bottom tab (06 §6.1) |
| nav.tab.explore | Explore | bottom tab, client mode |
| nav.tab.jobs | Jobs | bottom tab, freelancer mode |
| nav.tab.messages | Messages | bottom tab |
| nav.tab.contracts | Contracts | bottom tab, client mode |
| nav.tab.wallet | Wallet | bottom tab, freelancer mode |
| nav.tab.account | Account | bottom tab |
| nav.switchToFreelancer | Switch to working | |
| nav.modeClient | Hiring | mode chip |
| nav.modeFreelancer | Working | mode chip |
| nav.search.placeholder | Search bookkeepers, social media managers, assistants… | |
| nav.skipToContent | Skip to content | a11y |

---

## 4. Landing page (`landing.*`)

### 4.1 Hero
| key | copy | notes |
|---|---|---|
| landing.hero.eyebrow | Ghana's marketplace for accounting, marketing and admin help | |
| landing.hero.title | Your skills. Your work. Your rules. | fixed brand line |
| landing.hero.subtitle | Find freelance talent. Get hired. | fixed brand line |
| landing.hero.body | Hire verified Ghanaian freelancers to keep your books, grow your Instagram or handle your WhatsApp orders. Pay in cedis with MoMo. Your money stays protected until you're happy with the work. | |
| landing.hero.ctaClient | Find a freelancer | |
| landing.hero.ctaFreelancer | Start earning | |
| landing.hero.trustLine | Every freelancer is ID-checked and approved by our team before they appear here. | |

### 4.2 Audience split
| key | copy |
|---|---|
| landing.forClients.title | For businesses |
| landing.forClients.body | Tell us what you need and compare people by their real reviews. You pay a part at a time, and if the work isn't right, you don't pay for it. |
| landing.forClients.cta | Post a job for free |
| landing.forFreelancers.title | For freelancers |
| landing.forFreelancers.body | Sell ready-made packages or send proposals for free. Keep your monthly clients here and get paid straight to your MoMo. |
| landing.forFreelancers.cta | Apply to join |

### 4.3 How it works
| key | copy |
|---|---|
| landing.how.title | How GigWura works |
| landing.how.step1.title | Find the right person |
| landing.how.step1.body | Browse packages, post a job, or let our team pick a shortlist for you. |
| landing.how.step2.title | Pay into SecurePay |
| landing.how.step2.body | Pay for one milestone with MoMo or card. The freelancer sees it's paid and starts work. |
| landing.how.step3.title | Approve and release |
| landing.how.step3.body | When the work is delivered and you're happy, approve it. The freelancer gets paid to their MoMo or bank. |

### 4.4 SecurePay explainer
| key | copy |
|---|---|
| landing.securepay.title | SecurePay keeps both sides safe |
| landing.securepay.body | You pay before work starts, so the freelancer knows the money is real. We hold it until you approve the delivery, so you know you'll get what you paid for. If something goes wrong, our team steps in and looks at the facts. |
| landing.securepay.point1 | Pay one milestone at a time, starting from 50% |
| landing.securepay.point2 | Approve within {autoApproveDays} days of delivery, or ask for changes |
| landing.securepay.point3 | Real people review every dispute |
| landing.securepay.pinWarning | GigWura will never ask for your MoMo PIN. You only enter it on your own phone, in the MoMo prompt. |

### 4.5 Categories
| key | copy |
|---|---|
| landing.categories.title | What you can get done |
| landing.categories.accounting.title | Accounting and finance |
| landing.categories.accounting.body | Monthly bookkeeping, VAT and E-VAT setup, GRA filing, payroll with SSNIT and PAYE. |
| landing.categories.marketing.title | Digital marketing |
| landing.categories.marketing.body | Instagram and TikTok handling, Meta ads, Google Business Profile, WhatsApp catalogues. |
| landing.categories.admin.title | Admin and virtual assistance |
| landing.categories.admin.body | Order handling on WhatsApp, data entry, email and calendar help, customer replies in Twi, Ga or English. |

### 4.6 Trust section
| key | copy |
|---|---|
| landing.trust.title | Built for trust in Ghana |
| landing.trust.idCheck.title | Ghana Card checked |
| landing.trust.idCheck.body | Freelancers verify with their Ghana Card and a live selfie. We don't keep a copy of the card. |
| landing.trust.approved.title | Approved by people |
| landing.trust.approved.body | Our team reviews every freelancer's profile and work samples before they go live. |
| landing.trust.credentials.title | Credentials you can see |
| landing.trust.credentials.body | ICAG and ACCA memberships are checked and shown as badges. |
| landing.trust.reviews.title | Reviews from real jobs |
| landing.trust.reviews.body | Only clients who paid through GigWura can leave a review. |
| landing.trust.support.title | Help on WhatsApp |
| landing.trust.support.body | Message a real person when you're stuck. |

### 4.7 FAQ (`landing.faq.*`)
| key | copy |
|---|---|
| landing.faq.title | Questions people ask |
| landing.faq.q1 | How much does it cost to hire? |
| landing.faq.a1 | Posting a job and talking to freelancers is free. When you pay for work, you pay the agreed price plus payment processing of {processingPercent}%. You'll see the full total before you pay. |
| landing.faq.q2 | How much does GigWura take from freelancers? |
| landing.faq.a2 | A GigWura fee of {feePercent}% of each payment you receive. Sending a proposal is free, and so is getting paid to your MoMo. |
| landing.faq.q3 | Is my money safe if the work isn't good? |
| landing.faq.a3 | Yes. Your payment sits in SecurePay until you approve the delivery. You can ask for changes, request a refund, or ask our team to step in. |
| landing.faq.q4 | How do freelancers get paid? |
| landing.faq.a4 | To MTN MoMo, Telecel Cash, AT Money or a Ghanaian bank account. Once money is available, payouts are usually sent within minutes. |
| landing.faq.q5 | What if I don't approve on time? |
| landing.faq.a5 | We remind you before the deadline. If you don't approve or ask for changes within {autoApproveDays} days of delivery, the milestone is approved automatically so the freelancer isn't left waiting. |
| landing.faq.q6 | Can I hire someone every month? |
| landing.faq.a6 | Yes. Monthly retainers renew each month. You pay for one month at a time and can pause or cancel with {noticeDays} days' notice. |
| landing.faq.q7 | Do I need a registered business? |
| landing.faq.a7 | No. Instagram shops, sole traders and companies are all welcome. Companies can add their registration details later. |
| landing.faq.q8 | Who checks the freelancers? |
| landing.faq.a8 | We do. Each freelancer verifies their Ghana Card with a live selfie, and our team reviews their profile and samples before approving them. |

### 4.8 Footer
| key | copy |
|---|---|
| landing.footer.tagline | Ghana-first freelance work, paid in cedis. |
| landing.footer.company | Company |
| landing.footer.about | About |
| landing.footer.contact | Contact |
| landing.footer.help | Help centre |
| landing.footer.howRanking | How ranking works |
| landing.footer.legal | Legal |
| landing.footer.terms | Terms of service |
| landing.footer.privacy | Privacy policy |
| landing.footer.refunds | Refund and cancellation policy |
| landing.footer.guidelines | Community guidelines |
| landing.footer.copyright | © {year} GigWura. Made in Ghana. |

---

## 5. Auth (`auth.*`)

| key | copy | notes |
|---|---|---|
| auth.signUp.title | Join GigWura | |
| auth.signUp.subtitle | One account for hiring and for working. | |
| auth.signUp.phoneLabel | Phone number | |
| auth.signUp.phoneHint | We'll text you a 6-digit code. | |
| auth.signUp.phonePlaceholder | 024 123 4567 | |
| auth.signUp.withPhone | Continue with phone | |
| auth.signUp.withGoogle | Continue with Google | |
| auth.signUp.withEmail | Use email instead | |
| auth.signUp.emailLabel | Email | |
| auth.signUp.passwordLabel | Password | |
| auth.signUp.passwordHint | At least 8 characters. A short sentence works well. | |
| auth.signUp.nameLabel | Your name | |
| auth.signUp.terms | By joining, you agree to our <terms>Terms</terms> and <privacy>Privacy policy</privacy>. | |
| auth.signUp.haveAccount | Already on GigWura? <link>Sign in</link> | |
| auth.signIn.title | Welcome back | |
| auth.signIn.subtitle | Sign in with the phone number or email you joined with. | |
| auth.signIn.forgot | Forgot password? | |
| auth.signIn.noAccount | New here? <link>Join GigWura</link> | |
| auth.otp.title | Enter the code | |
| auth.otp.body | We sent a 6-digit code to {phone}. It expires in 10 minutes. | |
| auth.otp.resend | Send a new code | |
| auth.otp.resendIn | You can ask for a new code in {seconds}s | |
| auth.otp.wrongNumber | Wrong number? <link>Change it</link> | |
| auth.otp.verifying | Checking… | |
| auth.reset.title | Reset your password | |
| auth.reset.body | Enter your email and we'll send you a link to set a new password. | |
| auth.reset.cta | Send reset link | |
| auth.reset.sent | Check your email. The link works for one hour. | |
| auth.reset.newPassword | New password | |
| auth.reset.done | Your password is updated. You're signed in. | |
| auth.mode.title | What brings you to GigWura? | |
| auth.mode.client.title | I want to hire | |
| auth.mode.client.body | Find help with accounting, marketing or admin work. | |
| auth.mode.freelancer.title | I want to work | |
| auth.mode.freelancer.body | Offer your skills and get paid to your MoMo. | |
| auth.mode.both | You can do both later from the same account. | |
| auth.error.invalidPhone | Enter a Ghana number, like 024 123 4567. | |
| auth.error.invalidCode | That code isn't right. Check the SMS and try again. | |
| auth.error.codeExpired | That code has expired. Ask for a new one. | |
| auth.error.tooManyCodes | You've asked for a lot of codes. Wait {minutes} minutes and try again. | |
| auth.error.wrongPassword | That email and password don't match. | |
| auth.error.emailInUse | There's already an account with this email. <link>Sign in instead</link> | |
| auth.error.weakPassword | Use at least 8 characters. | |
| auth.error.captcha | Please confirm you're a person and try again. | |
| auth.error.googleCancelled | Google sign-in was cancelled. | |
| auth.error.suspended | This account is suspended. See the email we sent you, or <link>contact support</link>. | |

---

## 6. Onboarding

### 6.1 Client (`onboarding.client.*`)
| key | copy | notes |
|---|---|---|
| onboarding.client.title | Tell us about your business | |
| onboarding.client.subtitle | This helps freelancers understand who they're working with. Takes about a minute. | |
| onboarding.client.name | Your name or business name | |
| onboarding.client.businessName | Business name | optional |
| onboarding.client.entityType | What kind of business is it? | |
| onboarding.client.entity.individual.label | Just me | |
| onboarding.client.entity.individual.hint | You're hiring for yourself or a side business. | |
| onboarding.client.entity.sole_proprietor.label | Sole proprietor | |
| onboarding.client.entity.sole_proprietor.hint | A business you own on your own, registered or not. Most Instagram and WhatsApp shops fit here. | |
| onboarding.client.entity.company.label | Company | |
| onboarding.client.entity.company.hint | A registered limited company or partnership. | |
| onboarding.client.entity.ngo.label | NGO or non-profit | |
| onboarding.client.entity.ngo.hint | A registered charity, foundation or association. | |
| onboarding.client.entity.government.label | Government or public body | |
| onboarding.client.entity.government.hint | A ministry, agency, assembly or state-owned organisation. | |
| onboarding.client.taxNote | Companies, NGOs and public bodies may need to withhold tax on payments for services under GRA rules. That's handled by your business, not by GigWura. | shown for company, ngo, government |
| onboarding.client.industry | Industry | |
| onboarding.client.teamSize | How many people work there? | |
| onboarding.client.region | Region | |
| onboarding.client.city | Town or city | optional |
| onboarding.client.links | Where can freelancers see your business? | optional |
| onboarding.client.linksHint | An Instagram, TikTok, Facebook page or website. | |
| onboarding.client.done.title | You're all set | |
| onboarding.client.done.body | Post a job and let freelancers come to you. If you'd rather not search, our team can suggest people. | |
| onboarding.client.done.postJob | Post a job | |
| onboarding.client.done.browse | Browse services | |
| onboarding.client.done.concierge | Get a shortlist from our team | |

### 6.2 Freelancer (`onboarding.freelancer.*`)
| key | copy | notes |
|---|---|---|
| onboarding.freelancer.title | Set up your freelancer profile | |
| onboarding.freelancer.subtitle | Our team reviews every profile before it goes live. A complete profile is usually approved within {hours} hours. | |
| onboarding.freelancer.progress | Step {step} of {total} | |
| onboarding.freelancer.step.basics | The basics | |
| onboarding.freelancer.step.skills | What you do | |
| onboarding.freelancer.step.rates | Your rates | |
| onboarding.freelancer.step.portfolio | Your work | |
| onboarding.freelancer.step.verify | Verify your ID | |
| onboarding.freelancer.step.review | Review and submit | |
| onboarding.freelancer.photo | Profile photo | |
| onboarding.freelancer.photoHint | A clear photo of your face, in good light. Clients hire people, so please no logos or cartoons. | |
| onboarding.freelancer.handle | Profile link | |
| onboarding.freelancer.handleHint | gigwura.com/@{handle}. Letters, numbers and hyphens. You can't change it after approval. | |
| onboarding.freelancer.handleTaken | That link is taken. Try adding your town or a number. | |
| onboarding.freelancer.headline | Headline | |
| onboarding.freelancer.headlineHint | One line that says what you do and for whom. Up to 70 characters. | |
| onboarding.freelancer.headlineExample | Example: Bookkeeper for small shops and restaurants | |
| onboarding.freelancer.bio | About you | |
| onboarding.freelancer.bioHint | What do you help businesses with, and what results have you had? Keep contact details out, they'll be removed. | |
| onboarding.freelancer.region | Where are you based? | |
| onboarding.freelancer.languages | Languages you work in | |
| onboarding.freelancer.languagesHint | Clients often need someone who can talk to their own customers. | |
| onboarding.freelancer.categories | Main category | |
| onboarding.freelancer.subcategories | Services you offer | |
| onboarding.freelancer.skills | Skills | |
| onboarding.freelancer.skillsHint | Add at least 3. Pick from the list or type your own. | |
| onboarding.freelancer.tools | Tools you use | |
| onboarding.freelancer.toolsHint | For example QuickBooks, Xero, Excel, Meta Ads Manager or Canva. | |
| onboarding.freelancer.rates.title | Set your starting prices | |
| onboarding.freelancer.rates.body | These show on your profile as a guide. You agree the final price with each client. | |
| onboarding.freelancer.rates.project | Projects from | |
| onboarding.freelancer.rates.monthly | Monthly work from | |
| onboarding.freelancer.rates.hourly | Hourly guide | optional |
| onboarding.freelancer.rates.feeNote | GigWura takes {feePercent}% of each payment you receive. Proposals and MoMo payouts are free. | |
| onboarding.freelancer.portfolio.title | Show your best work | |
| onboarding.freelancer.portfolio.body | Add at least one sample. Screenshots of a page you grew, a sample report with private details blurred, a before-and-after spreadsheet. | |
| onboarding.freelancer.portfolio.add | Add a sample | |
| onboarding.freelancer.experience | Work experience | optional |
| onboarding.freelancer.education | Education | optional |
| onboarding.freelancer.certifications | Certificates | optional |
| onboarding.freelancer.certificationsHint | Google, Meta, HubSpot and others. Add the link so clients can check it. | |
| onboarding.freelancer.review.title | Ready to submit? | |
| onboarding.freelancer.review.body | Check everything once more. After you submit, our team will look at your profile and let you know by SMS and email. | |
| onboarding.freelancer.review.missing | Finish these first: {items} | |
| onboarding.freelancer.review.submit | Submit for review | |

---

## 7. Profile (`profile.*`)

| key | copy | notes |
|---|---|---|
| profile.public.hire | Hire {firstName} | |
| profile.public.message | Message | |
| profile.public.services | Services | |
| profile.public.portfolio | Work samples | |
| profile.public.reviews | Reviews | |
| profile.public.about | About | |
| profile.public.tools | Tools | |
| profile.public.languages | Languages | |
| profile.public.experience | Experience | |
| profile.public.credentials | Credentials | |
| profile.public.availability.available | Available for new work | |
| profile.public.availability.limited | Taking a few new clients | |
| profile.public.availability.away | Away until {date} | |
| profile.public.stats.completed | {count, plural, one {# job done} other {# jobs done}} | |
| profile.public.stats.rehire | {count, plural, one {# client came back} other {# clients came back}} | |
| profile.public.stats.onTime | {percent}% on time | |
| profile.edit.title | Edit profile | |
| profile.edit.viewPublic | See how clients see you | |
| profile.edit.availability.label | Availability | |
| profile.edit.availability.message | Message for clients while you're away | |
| profile.edit.saved | Profile saved | toast |
| profile.edit.reviewNote | Changes to your headline or category may be checked by our team before they show. | |
| profile.portfolio.title | Title | |
| profile.portfolio.description | What did you do, and what changed for the client? | |
| profile.portfolio.link | Link | optional |
| profile.portfolio.limit | You can add up to {max} samples. | |
| profile.portfolio.blurNote | Blur names, phone numbers and amounts that belong to past clients. | |
| profile.client.public.title | About this client | |
| profile.client.public.hires | {count, plural, =0 {No hires yet} one {# hire} other {# hires}} | |
| profile.client.public.paymentVerified | Payment method verified | |

---

## 8. Freelancer application (`application.*`)

| key | copy | notes |
|---|---|---|
| application.submitted.title | Your profile is with our team | |
| application.submitted.body | We review new profiles within {hours} hours. You'll get an SMS and email when we're done. Meanwhile, you can draft your first service. | |
| application.submitted.draftService | Draft a service | |
| application.approved.title | You're approved. Welcome to GigWura! | one exclamation, real celebration |
| application.approved.body | Your profile is live. Publish a service or start sending proposals. | |
| application.approved.publish | Publish a service | |
| application.approved.findWork | Find work | |
| application.changes.title | A few changes needed | |
| application.changes.body | Our team looked at your profile and needs you to fix the points below. Make the changes and submit again. | |
| application.changes.resubmit | Submit again | |
| application.rejected.title | We can't approve this profile | |
| application.rejected.body | We explain why below. If you think we got it wrong, <link>talk to us on WhatsApp</link>. | |
| application.reason.photo_not_clear | Your photo needs to show your face clearly. Use good light and face the camera. | |
| application.reason.profile_incomplete | Some parts of your profile are empty. Fill in your headline, bio, skills and languages. | |
| application.reason.portfolio_weak | Your samples don't show enough of your work yet. Add one or two that show real results. | |
| application.reason.contact_details_in_profile | Your profile includes a phone number, email or social handle. Please remove it. Clients contact you through GigWura so both of you stay protected. | |
| application.reason.id_not_verified | We couldn't confirm your Ghana Card yet. Complete the ID check, then submit again. | |
| application.reason.category_mismatch | Your samples don't match the category you chose. Pick the category that fits your work best. | |
| application.reason.duplicate_account | It looks like you already have a GigWura account. Please sign in with that one, or contact support. | |
| application.reason.other | See the note from our team below. | |
| application.note | Note from the GigWura team | |

---

## 9. Identity verification (`kyc.*`)

| key | copy | notes |
|---|---|---|
| kyc.why.title | Verify your Ghana Card | |
| kyc.why.body | Clients hire with confidence when they know who they're working with. We check your Ghana Card details with the National Identification Authority and match them to a live selfie. | |
| kyc.why.privacy | We don't keep a photo or scan of your card. We store the result of the check and the last three characters of your card number. | |
| kyc.why.time | It takes about two minutes. | |
| kyc.why.cta | Start verification | |
| kyc.consent.title | Before we start | |
| kyc.consent.body | GigWura uses Smile ID to check your Ghana Card details and selfie against the National Identity Register. Your selfie is used only for this check. | |
| kyc.consent.checkbox | I agree to this check and to the <privacy>Privacy policy</privacy>. | |
| kyc.consent.cta | I agree, continue | |
| kyc.details.title | Your Ghana Card details | |
| kyc.details.number | Ghana Card number | |
| kyc.details.numberHint | It looks like GHA-123456789-0. | |
| kyc.details.givenNames | First and middle names | |
| kyc.details.lastName | Surname | |
| kyc.details.namesHint | Exactly as printed on your card. | |
| kyc.details.invalidNumber | That number doesn't look right. Check it follows GHA-123456789-0. | |
| kyc.selfie.title | Take a live selfie | |
| kyc.selfie.tip1 | Find good light and face it | |
| kyc.selfie.tip2 | Take off your hat and glasses | |
| kyc.selfie.tip3 | Hold your phone at eye level and follow the prompts | |
| kyc.selfie.cta | Open camera | |
| kyc.selfie.cameraBlocked | We need your camera for this step. Allow camera access in your browser settings, then try again. | |
| kyc.checking.title | We're checking your details | |
| kyc.checking.body | This usually takes under two minutes. You can leave this page. We'll let you know when it's done. | |
| kyc.result.verified | Your ID is verified. The "ID verified" badge is now on your profile. | |
| kyc.result.review | Thanks. Our team needs to take a closer look and will get back to you within 48 hours. | |
| kyc.result.livenessFailed | We couldn't confirm the selfie was taken live. Try again in good light, without filters. | |
| kyc.result.faceNoMatch | Your selfie didn't match the photo on your Ghana Card record. Try again, and make sure you're the card holder. | |
| kyc.result.idNotFound | We couldn't find that Ghana Card number. Check the number and your names, then try again. | |
| kyc.result.retakeSelfie | The selfie wasn't clear enough. Please take it again. This try won't count. | |
| kyc.result.providerDown | The ID service is busy right now. Your details are saved. Try again in a little while. | |
| kyc.result.attemptsLeft | {count, plural, one {You have # try left today.} other {You have # tries left today.}} | |
| kyc.result.noAttempts | You've used today's tries. Our team will review your check and contact you. | |
| kyc.result.tryAgain | Try again | |

---

## 10. Credentials (`credentials.*`)

| key | copy | notes |
|---|---|---|
| credentials.title | Professional credentials | |
| credentials.description | Add your membership and we'll check it. Verified credentials show as badges on your profile. | |
| credentials.body.label | Professional body | |
| credentials.body.ICAG | ICAG (Institute of Chartered Accountants, Ghana) | |
| credentials.body.ACCA | ACCA | |
| credentials.body.CIMA | CIMA | |
| credentials.body.CITG | CITG (Chartered Institute of Taxation, Ghana) | |
| credentials.body.CIMG | CIMG (Chartered Institute of Marketing, Ghana) | |
| credentials.memberNumber | Membership number | |
| credentials.practising | I hold an ICAG practising licence | |
| credentials.evidence | Certificate | optional |
| credentials.evidenceHint | A photo or PDF of your membership certificate. Please don't upload your Ghana Card here. | |
| credentials.submitted | Submitted. We usually check memberships within two working days. | |
| credentials.verified | Verified until {date} | |
| credentials.rejected | We couldn't confirm this membership. {note} | |
| credentials.expiring | Your {body} badge expires on {date}. Renew your membership and update it here. | |
| credentials.restricted | Statutory audit work is only open to ICAG members with a practising licence. | |

---

## 11. Services (`services.*`)

### 11.1 Editor
| key | copy | notes |
|---|---|---|
| services.list.title | My services | |
| services.list.empty.title | You haven't created a service yet | |
| services.list.empty.body | A service is a ready-made package clients can buy straight away, like "Monthly bookkeeping for small shops". | |
| services.list.create | Create a service | |
| services.list.limit | You can have up to {max} live services. | |
| services.editor.title | Create a service | |
| services.editor.step.overview | Overview | |
| services.editor.step.pricing | Pricing | |
| services.editor.step.description | Description | |
| services.editor.step.requirements | Questions for the client | |
| services.editor.step.gallery | Gallery | |
| services.editor.step.publish | Publish | |
| services.editor.titleLabel | Service title | |
| services.editor.titleHint | Say what the client gets. 15 to 80 characters. | |
| services.editor.titleExample | Example: I will handle your Instagram for one month | |
| services.editor.category | Category | |
| services.editor.subcategory | Subcategory | |
| services.editor.tags | Search tags | |
| services.editor.tagsHint | Up to 5 words clients might search for. | |
| services.editor.billing.label | How is it billed? | |
| services.editor.billing.one_off.label | One-off | |
| services.editor.billing.one_off.hint | The client pays once for a set piece of work. | |
| services.editor.billing.monthly.label | Monthly | |
| services.editor.billing.monthly.hint | Renews every month until the client pauses or cancels. Good for bookkeeping, social media and VA work. | |
| services.editor.tiers.title | Packages | |
| services.editor.tiers.body | Offer one package, or three so clients can choose. | |
| services.editor.tiers.useThree | Offer three packages | |
| services.editor.tier.basic | Basic | |
| services.editor.tier.standard | Standard | |
| services.editor.tier.premium | Premium | |
| services.editor.tier.name | Package name | |
| services.editor.tier.summary | What's included, in a sentence | |
| services.editor.tier.price | Price | |
| services.editor.tier.priceMonthly | Price per month | |
| services.editor.tier.delivery | Delivery time (days) | |
| services.editor.tier.deliveryMonthly | Days to first delivery each month | |
| services.editor.tier.revisions | Revisions included | |
| services.editor.tier.features | What's included | |
| services.editor.tier.addFeature | Add an item | |
| services.editor.tier.youReceive | You'll receive {amount} after the GigWura fee ({feePercent}%) | |
| services.editor.description | Description | |
| services.editor.descriptionHint | Explain how you work and what the client gets at the end. Mention anything you need from them before you start. Up to 1,500 characters. Contact details will be removed. | |
| services.editor.requirements.title | Questions for the client | |
| services.editor.requirements.body | Clients answer these after they pay. Your delivery time starts once they've answered. | |
| services.editor.requirements.add | Add a question | |
| services.editor.requirements.type.text | Written answer | |
| services.editor.requirements.type.choice | Multiple choice | |
| services.editor.requirements.type.file | File upload | |
| services.editor.requirements.required | Client must answer | |
| services.editor.requirements.example | Example: Which months of bank statements can you share? | |
| services.editor.gallery.title | Gallery | |
| services.editor.gallery.body | Add 1 to 4 images or PDFs. The first image is your cover. | |
| services.editor.publish.title | Ready to publish? | |
| services.editor.publish.body | Our team will check your service before it goes live. It usually takes less than a day. | |
| services.editor.publish.cta | Submit for review | |
| services.editor.significantEdit | Changing the title, category or packages sends this service back for a quick review. It stays hidden until it's approved. | |
| services.moderation.changes.title | Your service needs changes | |
| services.moderation.changes.body | {note} | admin note |
| services.moderation.reason.contact_details | Remove phone numbers, emails and social handles. | |
| services.moderation.reason.unclear_scope | Make it clearer what the client gets in each package. | |
| services.moderation.reason.wrong_category | Move this to the category that fits it. | |
| services.moderation.reason.image_quality | Use clearer images that show your own work. | |
| services.moderation.reason.restricted | This subcategory needs a verified credential first. | |
| services.moderation.reason.prohibited | This service isn't allowed on GigWura. See our community guidelines. | |
| services.actions.pause | Pause | |
| services.actions.resume | Make live again | |
| services.actions.archive | Archive | |

### 11.2 Service page and checkout
| key | copy | notes |
|---|---|---|
| services.page.compare | Compare packages | |
| services.page.select | Choose {tier} | |
| services.page.contact | Ask a question first | |
| services.page.requestQuote | Request a custom quote | |
| services.page.monthlyNote | Renews monthly. Pause or cancel with {noticeDays} days' notice. | |
| services.page.about | About this service | |
| services.page.aboutFreelancer | About {firstName} | |
| services.page.securepayNote | Paid with SecurePay. Your money is held until you approve the delivery. | |
| services.checkout.title | Review and pay | |
| services.checkout.package | Package | |
| services.checkout.price | Price | |
| services.checkout.processing | Payment processing ({processingPercent}%) | |
| services.checkout.total | Total to pay | |
| services.checkout.monthlyNote | This pays for the first month. We'll ask you to pay for each new month a few days before it starts. | |
| services.checkout.refundNote | If you get a refund, the price is returned. Payment processing isn't refunded. <link>Refund policy</link> | |
| services.checkout.pay | Pay {amount} | |
| services.checkout.methods | MoMo, card or bank transfer | |
| services.requirements.title | Tell {firstName} what they need | |
| services.requirements.body | Delivery starts when you send these answers. | |
| services.requirements.dueBy | Please answer by {date}, or the order will be cancelled and refunded. | |
| services.requirements.send | Send answers | |

---

## 12. SecurePay (`securepay.*`)

| key | copy | notes |
|---|---|---|
| securepay.explainer.title | How SecurePay works | |
| securepay.explainer.step1 | You pay for this milestone now. | |
| securepay.explainer.step2 | We hold the money while {firstName} works. | |
| securepay.explainer.step3 | You review the delivery and approve it, or ask for changes. | |
| securepay.explainer.step4 | Once you approve, {firstName} gets paid. | |
| securepay.explainer.autoApprove | If you don't respond within {autoApproveDays} days of delivery, it's approved automatically. We'll remind you first. | |
| securepay.pay.title | Pay into SecurePay | |
| securepay.pay.breakdown.milestone | {title} | milestone name |
| securepay.pay.breakdown.processing | Payment processing ({processingPercent}%) | |
| securepay.pay.breakdown.total | Total | |
| securepay.pay.cta | Pay {amount} | |
| securepay.momoPinWarning | GigWura will never ask for your MoMo PIN. Only enter it in the prompt on your own phone. | shown while Paystack popup is open |
| securepay.momo.approve.title | Check your phone | |
| securepay.momo.approve.body | Approve the {network} prompt for {amount} on your phone. You have 3 minutes. | network via select |
| securepay.momo.approve.noPrompt | No prompt? Dial *170# for MTN to see pending approvals, or try again. | |
| securepay.momo.timeout | The MoMo prompt timed out. No money was taken. Try again when you're ready. | |
| securepay.confirming.title | Confirming your payment | |
| securepay.confirming.body | This usually takes a minute or two. You can leave this page. | |
| securepay.confirming.slow | Still confirming. We'll notify you as soon as it's through. | after 3 min |
| securepay.funded.title | Payment received | |
| securepay.funded.body | {amount} is in SecurePay. {firstName} can start work. | |
| securepay.failed.title | Payment didn't go through | |
| securepay.failed.body | No money was taken. Check your balance or try another method. | |
| securepay.cancelled | You closed the payment window. Nothing was charged. | |
| securepay.badge | SecurePay protected | |

---

## 13. Jobs (`jobs.*`)

| key | copy | notes |
|---|---|---|
| jobs.post.title | Post a job | |
| jobs.post.subtitle | Free to post. Verified freelancers will send you proposals. | |
| jobs.post.templates.title | Start from a template | |
| jobs.post.templates.body | Pick the closest match and adjust it. Or start blank. | |
| jobs.post.templates.blank | Start from scratch | |
| jobs.post.step.basics | What you need | |
| jobs.post.step.budget | Budget and timing | |
| jobs.post.step.preferences | Preferences | |
| jobs.post.step.review | Review | |
| jobs.post.titleLabel | Job title | |
| jobs.post.titleExample | Example: Bookkeeper for a small pharmacy in Kumasi | |
| jobs.post.description | Describe the work | |
| jobs.post.descriptionHint | Describe the work and what a great result looks like. Mention what you already have, like records, logins or files. | |
| jobs.post.skills | Skills needed | |
| jobs.post.attachments | Attachments | optional |
| jobs.post.contractType.label | How do you want to pay? | |
| jobs.post.contractType.milestones.label | By milestone | |
| jobs.post.contractType.milestones.hint | A one-off project paid in parts. | |
| jobs.post.contractType.monthly.label | Every month | |
| jobs.post.contractType.monthly.hint | Ongoing work, paid one month at a time. | |
| jobs.post.budget.fixed | Fixed price | |
| jobs.post.budget.range | Price range | |
| jobs.post.budget.monthly | Monthly budget | |
| jobs.post.budget.min | From | |
| jobs.post.budget.max | To | |
| jobs.post.budget.hint | A realistic budget gets you better proposals. | |
| jobs.post.startBy | When should work start? | optional |
| jobs.post.duration | How long will it take? | optional |
| jobs.post.experience.label | Experience level | |
| jobs.post.experience.entry | Entry: newer freelancers at friendly prices | |
| jobs.post.experience.intermediate | Intermediate: solid experience | |
| jobs.post.experience.expert | Expert: deep experience, higher rates | |
| jobs.post.visibility.label | Who can see this job? | |
| jobs.post.visibility.public | Anyone on GigWura | |
| jobs.post.visibility.invite_only | Only freelancers I invite | |
| jobs.post.location.label | Where will the work happen? | |
| jobs.post.location.remote | Remote | |
| jobs.post.location.onsite_possible | Remote, with occasional visits in {region} | |
| jobs.post.languages | Languages the freelancer should speak | optional |
| jobs.post.review.title | Check your job | |
| jobs.post.review.body | Our team checks new jobs quickly. You'll get proposals once it's live. | |
| jobs.post.submit | Post job | |
| jobs.detail.proposals | {count, plural, =0 {No proposals yet} one {# proposal} other {# proposals}} | |
| jobs.detail.capReached | This job has reached {cap} proposals and isn't taking more. | freelancer view |
| jobs.detail.capReachedClient | You've received {cap} proposals, the most a job can take. Review them, or close the job. | client view |
| jobs.detail.invite | Invite to job | |
| jobs.detail.invited | Invited | |
| jobs.detail.close | Close job | |
| jobs.detail.markFilled | Mark as hired | |
| jobs.detail.stillHiring | Still hiring? Let freelancers know this job is active. | |
| jobs.detail.stillHiringYes | Yes, still hiring | |
| jobs.detail.postedBy | Posted by {name} in {region} | |
| jobs.rejected.body | We couldn't approve this job. {note} | |
| jobs.empty.client.title | No jobs yet | |
| jobs.empty.client.body | Post a job and verified freelancers will reply with proposals. | |

---

## 14. Proposals (`proposals.*`)

| key | copy | notes |
|---|---|---|
| proposals.new.title | Send a proposal | |
| proposals.new.allowance | {count, plural, one {You have # proposal left this month} other {You have # proposals left this month}} | meter label |
| proposals.new.allowanceReset | Your allowance resets on {date}. | |
| proposals.new.free | Proposals are free on GigWura. | |
| proposals.new.cover | Your message to the client | |
| proposals.new.coverHint | Show you read the job. Say how you'd approach it and point to a similar piece of work. 50 to 2,000 characters. | |
| proposals.new.pricing.milestones | Milestones | |
| proposals.new.pricing.addMilestone | Add a milestone | |
| proposals.new.pricing.split | Split 50% / 50% | quick action |
| proposals.new.pricing.monthly | Monthly price | |
| proposals.new.timeline | How many days will it take? | |
| proposals.new.attachments | Attachments | optional |
| proposals.new.feePreview | You'll receive {net} after the GigWura fee ({feePercent}%) | |
| proposals.new.send | Send proposal | |
| proposals.new.sent | Proposal sent. We'll let you know when the client replies. | toast |
| proposals.new.noneLeft | You've used all your proposals for this month. They reset on {date}. | |
| proposals.list.title | My proposals | |
| proposals.list.empty | You haven't sent any proposals yet. <link>Find work</link> | |
| proposals.client.title | Proposals | |
| proposals.client.shortlist | Shortlist | |
| proposals.client.decline | Decline | |
| proposals.client.hire | Hire | |
| proposals.client.declineTitle | Let {firstName} know why | |
| proposals.client.declineBody | Freelancers improve when they know the reason. They'll see the reason you pick. | |
| proposals.decline.budget | Price is outside my budget | |
| proposals.decline.experience | I need different experience | |
| proposals.decline.timing | The timing doesn't work | |
| proposals.decline.hired_other | I hired someone else | |
| proposals.decline.other | Another reason | |
| proposals.withdraw | Withdraw proposal | |
| proposals.withdrawConfirm | Withdraw this proposal? It won't be returned to your monthly allowance. | |
| proposals.edit | Edit proposal | |

---

## 15. Discovery and search (`discover.*`)

| key | copy | notes |
|---|---|---|
| discover.browse.title | Find talent | |
| discover.browse.services | Services | tab |
| discover.browse.freelancers | Freelancers | tab |
| discover.browse.jobs | Jobs | tab, freelancer mode |
| discover.search.placeholder | What do you need help with? | |
| discover.search.results | {count, plural, =0 {No results} one {# result} other {# results}} for "{query}" | |
| discover.filters.title | Filters | |
| discover.filters.apply | Show results | |
| discover.filters.clear | Clear all | |
| discover.filters.category | Category | |
| discover.filters.price | Price | |
| discover.filters.priceMin | Min | |
| discover.filters.priceMax | Max | |
| discover.filters.delivery.label | Delivery time | |
| discover.filters.delivery.any | Any time | |
| discover.filters.delivery.3 | Up to 3 days | |
| discover.filters.delivery.7 | Up to 7 days | |
| discover.filters.delivery.14 | Up to 14 days | |
| discover.filters.rating.label | Rating | |
| discover.filters.rating.4 | 4 stars and up | |
| discover.filters.verified | ID verified only | |
| discover.filters.credential | Credentials | |
| discover.filters.language | Speaks | |
| discover.filters.region | Based in | |
| discover.filters.availability | Available now | |
| discover.filters.billing | Billing | |
| discover.sort.label | Sort by | |
| discover.sort.relevance | Best match | |
| discover.sort.rating | Highest rated | |
| discover.sort.newest | Newest | |
| discover.sort.priceLow | Lowest price | |
| discover.sort.responseTime | Fastest to reply | |
| discover.sort.howItWorks | How ranking works | link |
| discover.newcomer | New on GigWura | label for boosted newcomers |
| discover.empty.title | Nothing matches yet | |
| discover.empty.body | Try fewer filters or a different word. Or tell our team what you need and we'll find people for you. | |
| discover.empty.concierge | Get a shortlist from our team | |

### 15.1 How ranking works (`ranking.*`)
| key | copy |
|---|---|
| ranking.title | How ranking works |
| ranking.intro | We want you to understand why you see what you see. Nobody can pay to rank higher on GigWura. |
| ranking.relevance.title | Relevance comes first |
| ranking.relevance.body | We match your search words against titles, skills, tags and descriptions. Titles count the most. |
| ranking.quality.title | Then the track record |
| ranking.quality.body | Among relevant results, freelancers with higher ratings, more completed jobs, more returning clients and faster replies rank higher. |
| ranking.newcomers.title | New freelancers get a fair look |
| ranking.newcomers.body | Approved freelancers with no reviews yet are shown in some results for their first weeks, marked "New on GigWura", so good people can get started. |
| ranking.away.title | Away means hidden |
| ranking.away.body | Freelancers who mark themselves as away don't appear in results until they're back. |
| ranking.filters.title | Your filters always win |
| ranking.filters.body | If you filter by price, region, language or credential, we only show results that match. |
| ranking.improve.title | Freelancers: how to rank better |
| ranking.improve.body | Complete your profile, reply to messages quickly, deliver on time and keep clients coming back. That's all it takes. |

---

## 16. Concierge (`concierge.*`)

| key | copy | notes |
|---|---|---|
| concierge.title | Tell us what you need | |
| concierge.subtitle | Our team will hand-pick two or three verified freelancers for you, usually within 48 hours. It's free. | |
| concierge.need | What do you need help with? | |
| concierge.chat.greeting | Hi. What do you need help with? | landing concierge card, GigWura bubble (06 §7) |
| concierge.chat.placeholder | Tell us what you need | composer placeholder |
| concierge.chat.chip.monthlyBooks | Monthly books | quick chip, accounting square |
| concierge.chat.chip.vat | VAT and E-VAT | quick chip, accounting square |
| concierge.chat.chip.instagram | Instagram handling | quick chip, marketing square |
| concierge.chat.chip.whatsappOrders | WhatsApp orders | quick chip, admin square |
| concierge.chat.send | Send | icon button aria-label |
| concierge.needHint | For example: "I sell shoes on Instagram and need someone to keep my books every month and file my VAT." | |
| concierge.category | Closest category | optional |
| concierge.budget | Rough budget | optional |
| concierge.timing | When do you need it? | optional |
| concierge.name | Your name | |
| concierge.phone | Phone number | |
| concierge.email | Email | optional |
| concierge.prefers.label | How should we reach you? | |
| concierge.prefers.whatsapp | WhatsApp | |
| concierge.prefers.call | Phone call | |
| concierge.prefers.email | Email | |
| concierge.submit | Send to the GigWura team | |
| concierge.whatsappInstead | Prefer to chat? <link>Message us on WhatsApp</link> | |
| concierge.done.title | Got it, thank you | |
| concierge.done.body | Someone from our team will contact you by {channel} within 48 hours with a shortlist. | |
| concierge.shortlist.title | Your shortlist is ready | |
| concierge.shortlist.body | We picked these freelancers for "{need}". Message them, or invite them to your job. | |

---

## 17. Offers and contracts (`offers.*`, `contracts.*`)

| key | copy | notes |
|---|---|---|
| offers.new.title | Send an offer | |
| offers.new.titleLabel | Contract title | |
| offers.new.description | What's included | |
| offers.new.type | Payment type | |
| offers.new.milestones | Milestones | |
| offers.new.defaultSplit | We've split the price 50% / 50%. Change it if you agreed something else. | |
| offers.new.monthlyAmount | Monthly price | |
| offers.new.deliverables | What's delivered each month | |
| offers.new.firstCycle | First month starts | |
| offers.new.notice | Notice to cancel (days) | |
| offers.new.revisions | Revisions per delivery | |
| offers.new.expires | This offer expires in {days} days. | |
| offers.new.send | Send offer | |
| offers.received.title | {name} sent you an offer | |
| offers.received.accept | Accept offer | |
| offers.received.decline | Decline | |
| offers.received.acceptNote | Accepting starts the contract. The client then pays for the first milestone into SecurePay. | freelancer |
| offers.received.acceptNoteClient | Accepting starts the contract. You'll pay for the first milestone next. | client receiving a custom offer |
| offers.withdraw | Withdraw offer | |
| offers.expired | This offer has expired. | |
| contracts.list.title | Contracts | |
| contracts.list.active | Active | |
| contracts.list.past | Past | |
| contracts.list.empty | No contracts yet. | |
| contracts.summary.value | Contract value | |
| contracts.summary.paid | Paid so far | |
| contracts.summary.inSecurePay | In SecurePay | |
| contracts.summary.feeNote | GigWura fee ({feePercent}%) is taken from each payment the freelancer receives. | |
| contracts.end.title | End this contract? | |
| contracts.end.body | Tell us why. Any milestone that's already paid needs to be finished, refunded or decided before the contract can end. | |
| contracts.end.reason | Reason | |
| contracts.end.cta | End contract | |
| contracts.completed.title | Contract complete | |
| contracts.completed.body | Nice work, both of you. Leave a review while it's fresh. | |

---

## 18. Workroom (`workroom.*`)

| key | copy | notes |
|---|---|---|
| workroom.tabs.messages | Messages | |
| workroom.tabs.milestones | Milestones | |
| workroom.tabs.files | Files | |
| workroom.tabs.deliveries | Deliveries | |
| workroom.tabs.activity | Activity | |
| workroom.header.with | with {name} | |
| workroom.milestone.payNow | Pay for this milestone | client |
| workroom.milestone.waitingForPayment | Waiting for {name} to pay before you start. | freelancer |
| workroom.milestone.startWork | Paid into SecurePay. You can start. | freelancer |
| workroom.milestone.due | Due {date} | |
| workroom.files.empty | Files you share here are kept with this contract. | |
| workroom.files.tooBig | Files can be up to {maxMb} MB. For bigger files, share a Google Drive or Dropbox link. | |
| workroom.activity.empty | Everything that happens in this contract will show here. | |

### 18.1 Activity feed lines (`activity.*`)
| key | copy |
|---|---|
| activity.contract_created | Contract started |
| activity.requirements_submitted | {actor} sent the project details |
| activity.milestone_added | Milestone added: {title} |
| activity.milestone_funding_started | {actor} started paying for {title} |
| activity.milestone_funded | {title} paid into SecurePay ({amount}) |
| activity.delivery_submitted | {actor} delivered {title} |
| activity.revision_requested | {actor} asked for changes to {title} |
| activity.milestone_approved | {actor} approved {title} |
| activity.milestone_auto_approved | {title} was approved automatically |
| activity.milestone_released | {amount} released to {name} |
| activity.refund_requested | {actor} asked for a refund of {amount} |
| activity.refund_accepted | Refund of {amount} accepted |
| activity.refund_declined | Refund request declined |
| activity.request_escalated | The request was passed to the GigWura team |
| activity.dispute_opened | {actor} opened a dispute on {title} |
| activity.dispute_decided | The GigWura team decided the dispute |
| activity.cycle_opened | {title} is ready to be paid |
| activity.retainer_paused | {actor} paused the retainer |
| activity.retainer_resumed | {actor} resumed the retainer |
| activity.retainer_cancelled | {actor} cancelled the retainer. The last month is {title}. |
| activity.contract_completed | Contract completed |
| activity.contract_ended | Contract ended by {actor} |
| activity.review_submitted | {actor} left a review |

---

## 19. Deliveries and revisions (`delivery.*`)

| key | copy | notes |
|---|---|---|
| delivery.submit.title | Deliver your work | |
| delivery.submit.message | Message to the client | |
| delivery.submit.messageHint | Say what you've delivered and how to use it. | |
| delivery.submit.files | Files | |
| delivery.submit.links | Links | |
| delivery.submit.cta | Submit delivery | |
| delivery.submit.note | Once you submit, {name} has {autoApproveDays} days to approve or ask for changes. | |
| delivery.review.title | {name} delivered {title} | |
| delivery.review.approve | Approve and release {amount} | |
| delivery.review.approveConfirm | Approve this delivery? {amount} goes to {name}. You can't undo this. | |
| delivery.review.requestChanges | Ask for changes | |
| delivery.review.revisionsLeft | {count, plural, =0 {No revisions left} one {# revision left} other {# revisions left}} | |
| delivery.review.noRevisions | You've used the revisions in this contract. You can approve, or request a refund if the work doesn't match what was agreed. | |
| delivery.review.changesTitle | What needs to change? | |
| delivery.review.changesHint | Be specific. Point to the file and the part that needs work. | |
| delivery.review.sendChanges | Send request | |
| delivery.countdown | Approve by {date}, or it will be approved automatically. | |
| delivery.countdownFreelancer | {name} has until {date} to respond. If they don't, it's approved automatically. | |
| delivery.approved.client | Approved. {name} will be paid. | |
| delivery.approved.freelancer | Approved. {amount} is on its way to your wallet. | |
| delivery.history | Earlier deliveries | |

---

## 20. Monthly retainers (`retainer.*`)

| key | copy | notes |
|---|---|---|
| retainer.label | Monthly retainer | |
| retainer.cycle | Month {number}: {start} to {end} | |
| retainer.nextCycle | Next month starts {date} | |
| retainer.payNext | Pay for next month | |
| retainer.payNextBody | Month {number} starts on {date}. Pay {amount} to keep the work going. | |
| retainer.unpaid | Next month hasn't been paid. Work pauses if it isn't paid within 7 days of the start date. | |
| retainer.checklist | This month's checklist | |
| retainer.pause.title | Pause this retainer? | |
| retainer.pause.body | No new months will start while it's paused. The current month continues as normal. | |
| retainer.pause.cta | Pause | |
| retainer.paused | Paused since {date} | |
| retainer.resume | Resume | |
| retainer.cancel.title | Cancel this retainer? | |
| retainer.cancel.body | With {noticeDays} days' notice, the last month will be {title}. Anything already paid for this month is finished and paid out as usual. | |
| retainer.cancel.cta | Cancel retainer | |
| retainer.cancelled | Ends after {title} | |

---

## 21. Wallet and payouts (`wallet.*`)

| key | copy | notes |
|---|---|---|
| wallet.title | Wallet | |
| wallet.available.label | Available | |
| wallet.available.hint | Ready to send to your MoMo or bank. | |
| wallet.clearing.label | Clearing | |
| wallet.clearing.hint | Released by clients. Becomes available after {clearanceDays} days. | |
| wallet.inSecurePay.label | In SecurePay | |
| wallet.inSecurePay.hint | Paid by clients for work in progress. Released when they approve. | |
| wallet.earnedLifetime | Earned on GigWura | |
| wallet.nextAvailable | {amount} becomes available on {date} | |
| wallet.withdraw.cta | Withdraw {amount} | |
| wallet.withdraw.title | Withdraw to {method} | |
| wallet.withdraw.body | Payouts are usually sent within minutes. MoMo payouts are free. | |
| wallet.withdraw.otp | For your safety, enter the code we sent to {phone}. | |
| wallet.withdraw.done | {amount} is on its way to {method}. | |
| wallet.withdraw.minimum | You can withdraw once you have at least {amount} available. | |
| wallet.autoPayout | Send money to me automatically when it's available | toggle |
| wallet.split.title | We'll send this in parts | |
| wallet.split.body | MoMo wallets have daily limits, so we'll send {amount} as {count} payouts of up to {max} each. For large amounts, a bank account is faster. | |
| wallet.history.label | Payout history | |
| wallet.history.empty | Your payouts will show here. | |
| wallet.hold.kyc_or_status | On hold until your ID check is complete. | hold reason |
| wallet.hold.method_unverified | On hold until your payout account is confirmed. | |
| wallet.hold.below_minimum | Waiting until you have at least {amount} available. | |
| wallet.hold.admin_review | On hold while our team reviews your account. We'll contact you. | |
| wallet.hold.name_mismatch | On hold because the account name doesn't match your Ghana Card. Our team will check it. | |
| wallet.failed.body | We couldn't send {amount} to {method}. The money is back in your available balance. We'll try again, or you can check your payout details. | |
| wallet.methods.title | Payout accounts | |
| wallet.methods.empty | Add a MoMo wallet or bank account to get paid. | |
| wallet.methods.add | Add payout account | |
| wallet.methods.type | Where should we send your money? | |
| wallet.methods.network | Network | |
| wallet.methods.number | MoMo number | |
| wallet.methods.bank | Bank | |
| wallet.methods.accountNumber | Account number | |
| wallet.methods.checking | Checking the account name… | |
| wallet.methods.confirmTitle | Is this you? | |
| wallet.methods.confirmBody | The account is registered to <b>{accountName}</b>. | |
| wallet.methods.confirmYes | Yes, that's me | |
| wallet.methods.confirmNo | No, change it | |
| wallet.methods.mismatch | This name is different from your Ghana Card. You can still add it, but payouts will wait for a quick check by our team. | |
| wallet.methods.default | Default | |
| wallet.methods.makeDefault | Make default | |
| wallet.methods.otp | Enter the code we sent to {phone} to add this account. | |
| wallet.methods.added | Payout account added. We sent you a confirmation. | |
| wallet.methods.duplicate | This account is already linked to another GigWura profile. Our team will review it. | |

### 21.1 Client payments page (`payments.*`)
| key | copy |
|---|---|
| payments.title | Payments |
| payments.empty | Payments you make through SecurePay will show here. |
| payments.receipt | Receipt |
| payments.refunds | Refunds |

---

## 22. Receipts (`receipt.*`)

| key | copy | notes |
|---|---|---|
| receipt.title.payment | Payment receipt | |
| receipt.title.payout | Payout receipt | |
| receipt.title.refund | Refund receipt | |
| receipt.number | Receipt {number} | |
| receipt.date | Date | |
| receipt.paidBy | Paid by | |
| receipt.paidTo | Paid to | |
| receipt.contract | Contract | |
| receipt.line.milestone | {title} | |
| receipt.line.processing | Payment processing | |
| receipt.line.gross | Amount released | payout receipts |
| receipt.line.fee | GigWura fee ({feePercent}%) | |
| receipt.line.net | You received | |
| receipt.line.refund | Refund | |
| receipt.total | Total | |
| receipt.whtNote | If your business withholds tax on payments for services, that's handled by your business under GRA rules. GigWura doesn't withhold tax. | company, ngo, government clients |
| receipt.download | Download PDF | |
| receipt.footer | GigWura · gigwura.com · Questions? Message us on WhatsApp. | |

---

## 23. Messages (`messages.*`)

| key | copy | notes |
|---|---|---|
| messages.title | Messages | |
| messages.empty.title | No messages yet | |
| messages.empty.body | When you message a freelancer or client, the conversation shows up here. | |
| messages.input.placeholder | Write a message | |
| messages.input.attach | Attach a file | |
| messages.masked | We hid contact details in this message. Keep payments and calls on GigWura so SecurePay can protect you. | system notice under masked message |
| messages.maskedSender | Contact details were hidden from your message. Sharing them before a contract starts isn't allowed. | shown to sender |
| messages.blocked | You've blocked this person. They can't message you. | |
| messages.blockedBy | You can't reply to this conversation. | |
| messages.seen | Seen | |
| messages.sending | Sending… | |
| messages.failed | Not sent. Tap to retry. | |
| messages.offlineQueued | You're offline. We'll send this when you're back. | |
| messages.contextJob | About: {title} | |
| messages.tooFast | You're sending messages very quickly. Wait a moment and try again. | |

---

## 24. Notifications (`notif.*`)

Each type has an in-app title and body. The `href` is set by the server.

| key | copy |
|---|---|
| notif.application_decided.title | Your profile review is done |
| notif.application_decided.body | {decision, select, approved {You're approved. Your profile is live.} changes_requested {A few changes are needed before we can approve you.} other {See the result of your review.}} |
| notif.verification_result.title | ID check {result, select, verified {complete} other {update}} |
| notif.verification_result.body | {result, select, verified {Your Ghana Card is verified.} manual_review {Our team is taking a closer look.} other {We couldn't verify your ID. See what to do next.}} |
| notif.proposal_received.title | New proposal |
| notif.proposal_received.body | {name} sent a proposal for "{job}". |
| notif.proposal_status.title | Update on your proposal |
| notif.proposal_status.body | {status, select, shortlisted {You've been shortlisted for "{job}".} declined {You weren't selected for "{job}".} hired {You're hired for "{job}".} other {"{job}" has closed.}} |
| notif.offer_received.title | You have an offer |
| notif.offer_received.body | {name} sent you an offer for "{title}". It expires on {date}. |
| notif.offer_status.title | Offer {status, select, accepted {accepted} declined {declined} expired {expired} other {updated}} |
| notif.offer_status.body | {name} {status, select, accepted {accepted your offer for "{title}".} declined {declined your offer for "{title}".} other {didn't respond to "{title}" in time.}} |
| notif.contract_started.title | Contract started |
| notif.contract_started.body | "{title}" with {name} has started. |
| notif.requirements_needed.title | {name} needs a few details |
| notif.requirements_needed.body | Answer the questions for "{title}" so work can begin. |
| notif.milestone_awaiting_funding.title | Ready for payment |
| notif.milestone_awaiting_funding.body | Pay {amount} for "{title}" to keep the work going. |
| notif.milestone_funded.title | Payment received |
| notif.milestone_funded.body | {amount} for "{title}" is in SecurePay. |
| notif.delivery_submitted.title | Work delivered |
| notif.delivery_submitted.body | {name} delivered "{title}". Review it by {date}. |
| notif.revision_requested.title | Changes requested |
| notif.revision_requested.body | {name} asked for changes to "{title}". |
| notif.auto_approve_reminder.title | {count, plural, one {# day left to review} other {# days left to review}} |
| notif.auto_approve_reminder.body | "{title}" will be approved automatically on {date} unless you ask for changes. |
| notif.milestone_released.title | You've been paid |
| notif.milestone_released.body | {name} approved "{title}". {amount} is clearing in your wallet. |
| notif.funds_available.title | Money available |
| notif.funds_available.body | {amount} is available to withdraw. |
| notif.payout_sent.title | Payout sent |
| notif.payout_sent.body | {amount} was sent to {method}. |
| notif.payout_failed.title | Payout didn't go through |
| notif.payout_failed.body | We couldn't send {amount} to {method}. Check your payout account. |
| notif.cycle_opened.title | New month ready |
| notif.cycle_opened.body | Month {number} of "{title}" starts on {date}. Pay {amount} to continue. |
| notif.request_received.title | {type, select, cancel_contract {Cancellation request} other {Refund request}} |
| notif.request_received.body | {name} sent a request on "{title}". Reply by {date}. |
| notif.request_status.title | Request {status, select, accepted {accepted} declined {declined} escalated {passed to our team} other {updated}} |
| notif.request_status.body | Your request on "{title}" was {status, select, accepted {accepted.} declined {declined. You can ask our team to step in.} escalated {passed to the GigWura team.} other {updated.}} |
| notif.dispute_update.title | Dispute update |
| notif.dispute_update.body | {state, select, awaiting_response {{name} opened a dispute on "{title}". Respond by {date}.} under_review {Our team is reviewing the dispute on "{title}".} decided {The dispute on "{title}" has been decided.} other {There's an update on "{title}".}} |
| notif.review_received.title | New review |
| notif.review_received.body | {name} reviewed your work on "{title}". |
| notif.message_received.title | New message |
| notif.message_received.body | {name}: {preview} |
| notif.concierge_shortlist.title | Your shortlist is ready |
| notif.concierge_shortlist.body | We picked {count} freelancers for your request. |
| notif.account_status.title | Account update |
| notif.account_status.body | {status, select, suspended {Your account has been suspended. See why and how to appeal.} active {Your account is active again.} other {There's an update on your account.}} |
| notif.list.title | Notifications |
| notif.list.empty | You're all caught up. |
| notif.list.markAllRead | Mark all as read |

---

## 25. Reviews (`reviews.*`)

| key | copy | notes |
|---|---|---|
| reviews.prompt.client | How did {name} do on "{title}"? | |
| reviews.prompt.freelancer | How was working with {name}? | |
| reviews.sealed | Reviews stay hidden until you both submit, or {days} days pass. Then they're published together, so nobody can reply to a review before writing their own. | |
| reviews.dim.quality | Quality of work | client to freelancer |
| reviews.dim.communication | Communication | both |
| reviews.dim.timeliness | On time | client to freelancer |
| reviews.dim.value | Value for money | client to freelancer |
| reviews.dim.clarity | Clear instructions | freelancer to client |
| reviews.dim.payment_promptness | Paid promptly | freelancer to client |
| reviews.text | Write a few words | |
| reviews.textHint | What went well, and what could be better? 10 to 1,000 characters. | |
| reviews.submit | Submit review | |
| reviews.submitted | Thanks. Your review will be published when {name} submits theirs, or on {date}. | |
| reviews.reply | Reply publicly | |
| reviews.replyHint | You can reply once. Keep it calm and factual. | |
| reviews.report | Report review | |
| reviews.hidden | This review was removed for breaking our guidelines. | |
| reviews.empty | No reviews yet. | |

---

## 26. Requests: cancel and refund (`requests.*`)

| key | copy | notes |
|---|---|---|
| requests.refund.title | Request a refund | |
| requests.refund.body | {name} will be asked to reply within {days} days. If they don't, our team will step in. Nothing is decided automatically. | |
| requests.refund.amount | Amount | |
| requests.refund.full | Full refund ({amount}) | |
| requests.refund.partial | Part refund | |
| requests.refund.processingNote | Payment processing isn't refunded. Refunds can take up to 10 working days to reach you. | |
| requests.cancel.title | Ask to cancel this contract | |
| requests.cancel.body | {name} will be asked to agree. Anything already paid into SecurePay will be refunded or decided first. | |
| requests.reason.label | Reason | |
| requests.reason.not_delivered | Work wasn't delivered | |
| requests.reason.not_as_agreed | Work doesn't match what we agreed | |
| requests.reason.no_response | The other person stopped responding | |
| requests.reason.changed_plans | My plans changed | |
| requests.reason.mutual | We agreed to stop | |
| requests.reason.other | Something else | |
| requests.note | Explain what happened | |
| requests.send | Send request | |
| requests.respond.title | {name} sent a {type, select, cancel_contract {cancellation} other {refund}} request | |
| requests.respond.accept | Accept | |
| requests.respond.decline | Decline | |
| requests.respond.declineNote | Explain why. If you decline, {name} can ask our team to decide. | |
| requests.respond.deadline | Reply by {date}. | |
| requests.escalate | Ask the GigWura team to decide | |

---

## 27. Disputes (`disputes.*`)

| key | copy | notes |
|---|---|---|
| disputes.open.title | Ask our team to decide | |
| disputes.open.body | A real person from GigWura will look at the contract, messages and deliveries in the Workroom. We aim to decide within {days} days. The money stays in SecurePay until then. | |
| disputes.open.statement | Tell us what happened | |
| disputes.open.evidence | Add evidence | |
| disputes.open.evidenceHint | Screenshots, files or anything else that helps. Everything in the Workroom is already included. | |
| disputes.open.cta | Open dispute | |
| disputes.respond.title | {name} opened a dispute | |
| disputes.respond.body | Give your side by {date}. If you don't respond, our team will decide using what's in the Workroom. | |
| disputes.respond.cta | Send my response | |
| disputes.review.body | Our team is reviewing this dispute. We'll message you both if we need anything. | |
| disputes.decision.title | Decision on "{title}" | |
| disputes.decision.release_full | The full amount is released to {freelancer}. | |
| disputes.decision.refund_full | The full amount is refunded to {client}. | |
| disputes.decision.split | {freelancerAmount} is released to {freelancer} and {clientAmount} is refunded to {client}. | |
| disputes.decision.rationale | Why we decided this | |
| disputes.decision.final | This decision is final for this milestone. | |

---

## 28. Safety (`safety.*`)

| key | copy | notes |
|---|---|---|
| safety.report.title | Report this {target, select, user {person} service {service} job {job} message {message} review {review} other {content}} | |
| safety.report.reason.label | What's wrong? | |
| safety.report.reason.scam | It looks like a scam | |
| safety.report.reason.off_platform | They asked to pay or talk outside GigWura | |
| safety.report.reason.harassment | Rude, abusive or threatening | |
| safety.report.reason.fake | Fake profile or fake work | |
| safety.report.reason.prohibited | Not allowed on GigWura | |
| safety.report.reason.spam | Spam | |
| safety.report.reason.other | Something else | |
| safety.report.details | Tell us more | optional |
| safety.report.sent | Thanks. Our team will look into it. We won't tell them who reported. | |
| safety.block.title | Block {name}? | |
| safety.block.body | They won't be able to message you. Any active contract stays open so it can be finished or ended properly. | |
| safety.scam.banner | GigWura will never ask for your MoMo PIN, a "release fee" or payment outside SecurePay. If someone does, report them. | |
| safety.offPlatform.warning | Paying outside GigWura means SecurePay can't protect you, and it's against our rules. | |
| safety.suspended.title | Your account is suspended | |
| safety.suspended.body | {message} | admin message |
| safety.suspended.funds | Money you've already earned is safe. Our team will review it and help you withdraw it. | |
| safety.suspended.appeal | To appeal, contact {appealContact}. Tell us your account email or phone number. | |

---

## 29. Account and settings (`settings.*`)

| key | copy | notes |
|---|---|---|
| settings.title | Settings | |
| settings.account | Account | |
| settings.name | Name | |
| settings.phone | Phone number | |
| settings.email | Email | |
| settings.password | Password | |
| settings.modes.label | Hiring and working | |
| settings.modes.addFreelancer | Start working on GigWura | |
| settings.modes.addClient | Start hiring on GigWura | |
| settings.notifications.label | Notifications | |
| settings.notifications.email | Email me about | |
| settings.notifications.sms | Text me about payments and payouts | |
| settings.notifications.smsHint | We only send SMS for codes and money updates. | |
| settings.privacy | Privacy and data | |
| settings.export.title | Download my data | |
| settings.export.body | We'll prepare a file with your profile, contracts and messages and email you a link within 48 hours. | |
| settings.export.cta | Request download | |
| settings.delete.title | Delete my account | |
| settings.delete.body | We'll close your account and remove your personal details. Records of payments and contracts are kept as the law requires. You can't delete your account while a contract is active or money is waiting in your wallet. | |
| settings.delete.cta | Request deletion | |
| settings.delete.confirm | Type DELETE to confirm | |
| settings.delete.blocked | Finish your active contracts and withdraw your balance first. | |
| settings.saved | Settings saved | |

---

## 30. Errors (`errors.*`)

| key | copy | notes |
|---|---|---|
| errors.generic | Something went wrong on our side. Try again in a moment. | |
| errors.offline | You're offline. Check your data or Wi-Fi. | |
| errors.notFound.title | We can't find that page | |
| errors.notFound.body | It may have moved, or the link is wrong. | |
| errors.forbidden | You don't have access to this. | |
| errors.sessionExpired | You've been signed out. Sign in again to continue. | |
| errors.rateLimited | That's a lot of requests in a short time. Wait a minute and try again. | |
| errors.validation | Check the highlighted fields. | |
| errors.illegalTransition | This has already changed. Refresh to see the latest. | ILLEGAL_TRANSITION |
| errors.suspended | Your account is suspended, so this action isn't available. | |
| errors.upload.tooLarge | That file is too big. The limit is {maxMb} MB. | |
| errors.upload.wrongType | That file type isn't supported. Use JPG, PNG, WebP, PDF, Word, Excel or CSV. | |
| errors.upload.failed | Upload failed. Check your connection and try again. | |
| errors.milestone.notFundable | This milestone can't be paid right now. Refresh to see its latest status. | MILESTONE_NOT_FUNDABLE |
| errors.milestone.notSubmittable | This milestone isn't ready for delivery yet. | |
| errors.milestone.noRevisionsLeft | There are no revisions left on this delivery. | |
| errors.milestone.amountTooSmall | Each milestone needs to be at least {amount}. | |
| errors.milestone.amountTooLarge | Each milestone can be up to {amount}. | |
| errors.payment.initFailed | We couldn't start the payment. Nothing was charged. Try again. | |
| errors.payment.failed | The payment didn't go through. No money was taken. | |
| errors.payment.abandoned | The payment wasn't completed. You can try again any time. | |
| errors.payment.mismatch | We received a payment that doesn't match this milestone. Our team is checking it and will contact you. | amount mismatch |
| errors.payment.duplicate | This milestone was already paid. Any extra payment will be refunded to you. | |
| errors.payout.minimum | You need at least {amount} available to withdraw. | |
| errors.payout.noMethod | Add a payout account first. | |
| errors.payout.onHold | Payouts are on hold for your account. See the reason in your wallet. | |
| errors.payout.lowBalance | Your payout is queued and will be sent shortly. | provider balance not ready; neutral wording |
| errors.payoutMethod.resolveFailed | We couldn't check that account. Check the number and network, then try again. | |
| errors.kyc.invalidNumber | That Ghana Card number doesn't look right. | |
| errors.kyc.tooManyAttempts | You've used today's tries. Our team will review your check. | |
| errors.kyc.duplicate | This Ghana Card is already linked to another GigWura account. Our team will review it. | |
| errors.proposal.allowanceUsed | You've used this month's proposals. They reset on {date}. | |
| errors.proposal.capReached | This job isn't taking more proposals. | |
| errors.proposal.duplicate | You've already sent a proposal for this job. | |
| errors.proposal.notApproved | Your profile needs to be approved before you can send proposals. | |
| errors.service.limit | You've reached the limit of {max} live services. | |
| errors.service.restricted | This subcategory needs a verified credential. | |
| errors.offer.expired | This offer has expired. | |
| errors.handle.taken | That profile link is taken. | |
| errors.otp.required | Enter the code we sent you to continue. | |

---

## 31. Emails (`email.*`)

Every email ends with the shared footer `email.footer`. Subjects stay under 60 characters.

| key | subject | body |
|---|---|---|
| email.welcome | Welcome to GigWura | Hi {name}, welcome to GigWura. You can hire verified Ghanaian freelancers, or offer your own skills, from the same account. If you get stuck, reply to this email or message us on WhatsApp. |
| email.applicationApproved | You're approved on GigWura | Hi {name}, our team has approved your profile and it's now live at {profileUrl}. Next, publish a service so clients can buy from you straight away, or browse open jobs and send a proposal. Proposals are free. |
| email.applicationChanges | A few changes to your GigWura profile | Hi {name}, thanks for applying. Before we can approve your profile, please fix the following: {reasons}. Make the changes and submit again. We'll take another look within {hours} hours. |
| email.verificationResult | Your ID check: {resultLabel} | Hi {name}, {resultBody} You can see the details on your profile. |
| email.proposalReceived | New proposal for "{job}" | Hi {name}, {freelancer} sent a proposal for "{job}" at {amount}. Compare proposals and message freelancers from your job page: {jobUrl} |
| email.offerReceived | {name} sent you an offer | Hi {recipient}, {name} sent you an offer for "{title}" worth {amount}. It expires on {date}. Review it here: {offerUrl} |
| email.milestoneFunded | Payment received for "{title}" | Hi {name}, {amount} for "{title}" is now in SecurePay. {freelancerNote} Your receipt is attached. |
| email.deliverySubmitted | "{title}" has been delivered | Hi {name}, {freelancer} delivered "{title}". Review the work and approve it, or ask for changes, by {date}. If you don't respond by then, it will be approved automatically. Open the Workroom: {workroomUrl} |
| email.approvalReminder | {days} days left to review "{title}" | Hi {name}, a reminder that "{title}" will be approved automatically on {date}. If something needs to change, ask for changes before then. |
| email.payoutSent | {amount} is on its way | Hi {name}, we sent {amount} to {method}. Most MoMo payouts arrive within minutes. Bank transfers can take longer. Your receipt is attached. |
| email.payoutFailed | Your payout didn't go through | Hi {name}, we couldn't send {amount} to {method}, so the money is back in your available balance. Please check your payout account in your wallet. We'll try again automatically. |
| email.cycleOpened | Month {number} of "{title}" is ready | Hi {name}, month {number} of your retainer with {freelancer} starts on {date}. Pay {amount} so the work can continue without a gap. |
| email.requestReceived | Request on "{title}" | Hi {name}, {requester} sent a {typeLabel} request on "{title}". Please reply by {date}. If you don't, the GigWura team will step in. |
| email.disputeDecided | Decision on "{title}" | Hi {name}, our team has reviewed the dispute on "{title}". {decision} You can read the reasons in the Workroom. |
| email.accountSuspended | Your GigWura account is suspended | Hi {name}, we've suspended your account. Reason: {message}. Money you've already earned is safe, and our team will help you withdraw it after review. To appeal, contact {appealContact}. |
| email.dataExport | Your GigWura data is ready | Hi {name}, your data download is ready. The link works for 7 days: {url} |
| email.footer | n/a | You're getting this because you have a GigWura account. Manage emails in Settings. GigWura will never ask for your MoMo PIN or password. |

---

## 32. SMS (`sms.*`)

Sent from sender ID **GigWura**. Each message stays at or under 160 characters (GSM-7 safe), so the cedi sign is written as "GHS" in SMS. Every message has been length-checked with sample values.

| key | copy | max length check |
|---|---|---|
| sms.otp | Your GigWura code is {code}. It expires in 10 minutes. Never share it. GigWura will never call to ask for it. | 105 chars |
| sms.paymentReceived | GigWura: Payment of GHS {amount} for "{title}" is in SecurePay. Work can start. | ≤160 with titles truncated to 40 chars |
| sms.payoutSent | GigWura: GHS {amount} sent to your {network} {masked}. Check your wallet for details. | ≤160 |
| sms.disputeDecided | GigWura: A decision has been made on "{title}". Open the Workroom to see it. | ≤160, title truncated to 40 chars |
| sms.applicationApproved | GigWura: You're approved. Your profile is live. Publish a service to start getting hired. | ≤160 (optional, counts toward daily cap) |

---

## 33. Admin console (`admin.*`)

Terse labels. Ops staff only.

| key | copy |
|---|---|
| admin.nav.overview | Overview |
| admin.nav.applications | Applications |
| admin.nav.verification | Verification |
| admin.nav.moderation | Moderation |
| admin.nav.reports | Reports |
| admin.nav.disputes | Disputes |
| admin.nav.payments | Payments |
| admin.nav.payouts | Payouts |
| admin.nav.concierge | Concierge |
| admin.nav.users | Users |
| admin.nav.taxonomy | Categories |
| admin.nav.config | Config |
| admin.nav.audit | Audit log |
| admin.action.approve | Approve |
| admin.action.requestChanges | Request changes |
| admin.action.reject | Reject |
| admin.action.override | Override |
| admin.action.verify | Mark verified |
| admin.action.suspend | Suspend |
| admin.action.reinstate | Reinstate |
| admin.action.releaseHold | Release hold |
| admin.action.retry | Retry |
| admin.action.decide | Record decision |
| admin.action.hide | Hide |
| admin.action.dismiss | Dismiss |
| admin.action.assign | Assign to me |
| admin.action.sendShortlist | Send shortlist |
| admin.field.reason | Reason (required) |
| admin.field.note | Note to user |
| admin.field.internalNote | Internal note |
| admin.field.expiresAt | Expires on |
| admin.queue.empty | Queue is clear |
| admin.queue.overdue | Overdue |
| admin.queue.dueIn | Due in {duration} |
| admin.health.title | Payments health |
| admin.health.mismatches | Reconcile mismatches |
| admin.health.pendingPayouts | Payouts waiting |
| admin.health.balance | Paystack balance vs ledger |
| admin.config.warning | Changes apply to new contracts only. Existing contracts keep their snapshot. |
| admin.audit.actor | Who |
| admin.audit.action | What |
| admin.audit.when | When |

---

## 34. Legal pages (`legal.*`)

Titles and intros only. The full text is **TBD by counsel** before launch (launch checklist).

| key | copy |
|---|---|
| legal.terms.title | Terms of service |
| legal.terms.intro | These terms explain how GigWura works for clients and freelancers, including SecurePay, fees, cancellations and disputes. Please read them before you use GigWura. |
| legal.privacy.title | Privacy policy |
| legal.privacy.intro | This policy explains what personal data we collect, why, how long we keep it and your rights under Ghana's Data Protection Act, 2012 (Act 843). We never keep images of your Ghana Card. |
| legal.refunds.title | Refund and cancellation policy |
| legal.refunds.intro | How refunds, part refunds and cancellations work for milestones and monthly retainers, and how long refunds take to reach you. |
| legal.guidelines.title | Community guidelines |
| legal.guidelines.intro | The rules that keep GigWura fair and safe: honest profiles, original work, respectful messages, and every payment inside SecurePay. |
| legal.lastUpdated | Last updated {date} |
| legal.draftNotice | Draft for the GigWura pilot. Final text will be reviewed by our lawyers before launch. |

---

## 35. PWA and offline (`pwa.*`)

| key | copy | notes |
|---|---|---|
| pwa.install.title | Add GigWura to your home screen | |
| pwa.install.body | Open it like an app. It uses less data than you'd expect. | |
| pwa.install.cta | Add to home screen | |
| pwa.install.later | Not now | |
| pwa.offline.title | You're offline | |
| pwa.offline.body | Your drafts are saved on this phone. We'll send them when you're back online. | |
| pwa.update | A new version of GigWura is ready. | |
| pwa.updateCta | Refresh | |
| pwa.dataSaver | Data saver is on. Images load when you tap them. | |
| pwa.manifest.name | GigWura | manifest `name` |
| pwa.manifest.shortName | GigWura | |
| pwa.manifest.description | Find freelance talent. Get hired. | |

---

## 36. Copy QA

- **Writing method:** this deck was written in the curate-with-taste skill's Write mode, using the voice frame in §1.
- **Scanner run:** `prose_scan.py` was run on this file. It found zero em dashes and no negative-parallelism candidates. It flagged 9 triad candidates, which were reviewed in context. Five were rewritten: the two audience-split bodies (which also mirrored each other), the client onboarding finish screen, and two description hints. Four were kept because they list real options, such as the three ways to hire or the three actions available on a delivery.
- **Banned word:** "escrow" appears only in the rules that ban it (§1.3 and §1.4), and in this note.
- **SMS lengths:** checked with sample values. Titles inside SMS are truncated server-side to 40 characters.
- **Open copy items for the Lead:**
  - The legal page bodies are TBD by counsel.
  - The final WhatsApp support number comes from `SUPPORT_WHATSAPP_NUMBER`.
  - Any new screens added after the Design Gate need a copy pass with this skill.

## 37. Accessible status labels

| Key | Copy |
|---|---|
| status.a11y.milestone | Milestone status: {status} |
| status.a11y.payout | Payout status: {status} |

## 38. Foundation taxonomy and starter templates

These starter briefs are draft product copy for review with the implementation. Prices and delivery promises are deliberately left for the person posting.

| Key | Copy |
|---|---|
| taxonomy.subcategories.bookkeeping | Bookkeeping |
| templates.bookkeeping.job1.title | Help with monthly bookkeeping |
| templates.bookkeeping.job1.body | I need help with monthly bookkeeping. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.bookkeeping.service1.title | Monthly bookkeeping |
| templates.bookkeeping.service1.body | I can help with monthly bookkeeping. We will agree the scope, required information and delivery date before work starts. |
| templates.bookkeeping.job2.title | Help with catch-up bookkeeping |
| templates.bookkeeping.job2.body | I need help with catch-up bookkeeping. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.bookkeeping.service2.title | Catch-up bookkeeping |
| templates.bookkeeping.service2.body | I can help with catch-up bookkeeping. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.accounting-software | Accounting software |
| templates.accounting-software.job1.title | Help with accounting software setup |
| templates.accounting-software.job1.body | I need help with accounting software setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.accounting-software.service1.title | Accounting software setup |
| templates.accounting-software.service1.body | I can help with accounting software setup. We will agree the scope, required information and delivery date before work starts. |
| templates.accounting-software.job2.title | Help with accounting software migration |
| templates.accounting-software.job2.body | I need help with accounting software migration. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.accounting-software.service2.title | Accounting software migration |
| templates.accounting-software.service2.body | I can help with accounting software migration. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.tax | Tax |
| templates.tax.job1.title | Help with vAT and E-VAT setup |
| templates.tax.job1.body | I need help with vat and e-vat setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.tax.service1.title | VAT and E-VAT setup |
| templates.tax.service1.body | I can help with vat and e-vat setup. We will agree the scope, required information and delivery date before work starts. |
| templates.tax.job2.title | Help with tax return preparation |
| templates.tax.job2.body | I need help with tax return preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.tax.service2.title | Tax return preparation |
| templates.tax.service2.body | I can help with tax return preparation. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.payroll | Payroll |
| templates.payroll.job1.title | Help with monthly payroll preparation |
| templates.payroll.job1.body | I need help with monthly payroll preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.payroll.service1.title | Monthly payroll preparation |
| templates.payroll.service1.body | I can help with monthly payroll preparation. We will agree the scope, required information and delivery date before work starts. |
| templates.payroll.job2.title | Help with pAYE and SSNIT filing |
| templates.payroll.job2.body | I need help with paye and ssnit filing. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.payroll.service2.title | PAYE and SSNIT filing |
| templates.payroll.service2.body | I can help with paye and ssnit filing. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.financial-reporting | Financial reporting |
| templates.financial-reporting.job1.title | Help with management accounts |
| templates.financial-reporting.job1.body | I need help with management accounts. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.financial-reporting.service1.title | Management accounts |
| templates.financial-reporting.service1.body | I can help with management accounts. We will agree the scope, required information and delivery date before work starts. |
| templates.financial-reporting.job2.title | Help with cash-flow forecasts |
| templates.financial-reporting.job2.body | I need help with cash-flow forecasts. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.financial-reporting.service2.title | Cash-flow forecasts |
| templates.financial-reporting.service2.body | I can help with cash-flow forecasts. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.business-plans | Business plans and modelling |
| templates.business-plans.job1.title | Help with business plan preparation |
| templates.business-plans.job1.body | I need help with business plan preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.business-plans.service1.title | Business plan preparation |
| templates.business-plans.service1.body | I can help with business plan preparation. We will agree the scope, required information and delivery date before work starts. |
| templates.business-plans.job2.title | Help with financial model preparation |
| templates.business-plans.job2.body | I need help with financial model preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.business-plans.service2.title | Financial model preparation |
| templates.business-plans.service2.body | I can help with financial model preparation. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.statutory-audit | Statutory audit |
| templates.statutory-audit.job1.title | Help with annual statutory audit |
| templates.statutory-audit.job1.body | I need help with annual statutory audit. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.statutory-audit.service1.title | Annual statutory audit |
| templates.statutory-audit.service1.body | I can help with annual statutory audit. We will agree the scope, required information and delivery date before work starts. |
| templates.statutory-audit.job2.title | Help with statutory audit readiness |
| templates.statutory-audit.job2.body | I need help with statutory audit readiness. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.statutory-audit.service2.title | Statutory audit readiness |
| templates.statutory-audit.service2.body | I can help with statutory audit readiness. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.internal-audit | Internal audit and assurance |
| templates.internal-audit.job1.title | Help with internal controls review |
| templates.internal-audit.job1.body | I need help with internal controls review. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.internal-audit.service1.title | Internal controls review |
| templates.internal-audit.service1.body | I can help with internal controls review. We will agree the scope, required information and delivery date before work starts. |
| templates.internal-audit.job2.title | Help with internal audit support |
| templates.internal-audit.job2.body | I need help with internal audit support. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.internal-audit.service2.title | Internal audit support |
| templates.internal-audit.service2.body | I can help with internal audit support. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.financial-advisory | Financial advisory |
| templates.financial-advisory.job1.title | Help with fractional CFO support |
| templates.financial-advisory.job1.body | I need help with fractional cfo support. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.financial-advisory.service1.title | Fractional CFO support |
| templates.financial-advisory.service1.body | I can help with fractional cfo support. We will agree the scope, required information and delivery date before work starts. |
| templates.financial-advisory.job2.title | Help with inventory cost review |
| templates.financial-advisory.job2.body | I need help with inventory cost review. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.financial-advisory.service2.title | Inventory cost review |
| templates.financial-advisory.service2.body | I can help with inventory cost review. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.social-media | Social media management |
| templates.social-media.job1.title | Help with monthly social media management |
| templates.social-media.job1.body | I need help with monthly social media management. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.social-media.service1.title | Monthly social media management |
| templates.social-media.service1.body | I can help with monthly social media management. We will agree the scope, required information and delivery date before work starts. |
| templates.social-media.job2.title | Help with community management |
| templates.social-media.job2.body | I need help with community management. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.social-media.service2.title | Community management |
| templates.social-media.service2.body | I can help with community management. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.content-creation | Content creation |
| templates.content-creation.job1.title | Help with social media graphics |
| templates.content-creation.job1.body | I need help with social media graphics. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.content-creation.service1.title | Social media graphics |
| templates.content-creation.service1.body | I can help with social media graphics. We will agree the scope, required information and delivery date before work starts. |
| templates.content-creation.job2.title | Help with short-form video editing |
| templates.content-creation.job2.body | I need help with short-form video editing. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.content-creation.service2.title | Short-form video editing |
| templates.content-creation.service2.body | I can help with short-form video editing. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.paid-ads | Paid advertising |
| templates.paid-ads.job1.title | Help with advertising campaign setup |
| templates.paid-ads.job1.body | I need help with advertising campaign setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.paid-ads.service1.title | Advertising campaign setup |
| templates.paid-ads.service1.body | I can help with advertising campaign setup. We will agree the scope, required information and delivery date before work starts. |
| templates.paid-ads.job2.title | Help with advertising campaign management |
| templates.paid-ads.job2.body | I need help with advertising campaign management. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.paid-ads.service2.title | Advertising campaign management |
| templates.paid-ads.service2.body | I can help with advertising campaign management. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.seo-local | SEO and local search |
| templates.seo-local.job1.title | Help with google Business Profile setup |
| templates.seo-local.job1.body | I need help with google business profile setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.seo-local.service1.title | Google Business Profile setup |
| templates.seo-local.service1.body | I can help with google business profile setup. We will agree the scope, required information and delivery date before work starts. |
| templates.seo-local.job2.title | Help with website SEO review |
| templates.seo-local.job2.body | I need help with website seo review. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.seo-local.service2.title | Website SEO review |
| templates.seo-local.service2.body | I can help with website seo review. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.whatsapp-email | WhatsApp and email marketing |
| templates.whatsapp-email.job1.title | Help with whatsApp Business catalogue setup |
| templates.whatsapp-email.job1.body | I need help with whatsapp business catalogue setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.whatsapp-email.service1.title | WhatsApp Business catalogue setup |
| templates.whatsapp-email.service1.body | I can help with whatsapp business catalogue setup. We will agree the scope, required information and delivery date before work starts. |
| templates.whatsapp-email.job2.title | Help with email campaign preparation |
| templates.whatsapp-email.job2.body | I need help with email campaign preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.whatsapp-email.service2.title | Email campaign preparation |
| templates.whatsapp-email.service2.body | I can help with email campaign preparation. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.ecommerce | E-commerce |
| templates.ecommerce.job1.title | Help with online store setup |
| templates.ecommerce.job1.body | I need help with online store setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.ecommerce.service1.title | Online store setup |
| templates.ecommerce.service1.body | I can help with online store setup. We will agree the scope, required information and delivery date before work starts. |
| templates.ecommerce.job2.title | Help with product listing updates |
| templates.ecommerce.job2.body | I need help with product listing updates. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.ecommerce.service2.title | Product listing updates |
| templates.ecommerce.service2.body | I can help with product listing updates. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.influencer-marketing | Influencer marketing |
| templates.influencer-marketing.job1.title | Help with influencer shortlist |
| templates.influencer-marketing.job1.body | I need help with influencer shortlist. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.influencer-marketing.service1.title | Influencer shortlist |
| templates.influencer-marketing.service1.body | I can help with influencer shortlist. We will agree the scope, required information and delivery date before work starts. |
| templates.influencer-marketing.job2.title | Help with influencer campaign coordination |
| templates.influencer-marketing.job2.body | I need help with influencer campaign coordination. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.influencer-marketing.service2.title | Influencer campaign coordination |
| templates.influencer-marketing.service2.body | I can help with influencer campaign coordination. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.branding-design | Branding and design |
| templates.branding-design.job1.title | Help with brand identity kit |
| templates.branding-design.job1.body | I need help with brand identity kit. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.branding-design.service1.title | Brand identity kit |
| templates.branding-design.service1.body | I can help with brand identity kit. We will agree the scope, required information and delivery date before work starts. |
| templates.branding-design.job2.title | Help with promotional flyer design |
| templates.branding-design.job2.body | I need help with promotional flyer design. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.branding-design.service2.title | Promotional flyer design |
| templates.branding-design.service2.body | I can help with promotional flyer design. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.analytics | Marketing analytics |
| templates.analytics.job1.title | Help with website tracking setup |
| templates.analytics.job1.body | I need help with website tracking setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.analytics.service1.title | Website tracking setup |
| templates.analytics.service1.body | I can help with website tracking setup. We will agree the scope, required information and delivery date before work starts. |
| templates.analytics.job2.title | Help with monthly marketing report |
| templates.analytics.job2.body | I need help with monthly marketing report. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.analytics.service2.title | Monthly marketing report |
| templates.analytics.service2.body | I can help with monthly marketing report. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.general-va | General virtual assistance |
| templates.general-va.job1.title | Help with inbox and calendar management |
| templates.general-va.job1.body | I need help with inbox and calendar management. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.general-va.service1.title | Inbox and calendar management |
| templates.general-va.service1.body | I can help with inbox and calendar management. We will agree the scope, required information and delivery date before work starts. |
| templates.general-va.job2.title | Help with business research support |
| templates.general-va.job2.body | I need help with business research support. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.general-va.service2.title | Business research support |
| templates.general-va.service2.body | I can help with business research support. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.customer-support | Customer support |
| templates.customer-support.job1.title | Help with whatsApp order support |
| templates.customer-support.job1.body | I need help with whatsapp order support. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.customer-support.service1.title | WhatsApp order support |
| templates.customer-support.service1.body | I can help with whatsapp order support. We will agree the scope, required information and delivery date before work starts. |
| templates.customer-support.job2.title | Help with customer enquiry handling |
| templates.customer-support.job2.body | I need help with customer enquiry handling. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.customer-support.service2.title | Customer enquiry handling |
| templates.customer-support.service2.body | I can help with customer enquiry handling. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.data-spreadsheets | Data entry and spreadsheets |
| templates.data-spreadsheets.job1.title | Help with spreadsheet data clean-up |
| templates.data-spreadsheets.job1.body | I need help with spreadsheet data clean-up. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.data-spreadsheets.service1.title | Spreadsheet data clean-up |
| templates.data-spreadsheets.service1.body | I can help with spreadsheet data clean-up. We will agree the scope, required information and delivery date before work starts. |
| templates.data-spreadsheets.job2.title | Help with inventory spreadsheet setup |
| templates.data-spreadsheets.job2.body | I need help with inventory spreadsheet setup. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.data-spreadsheets.service2.title | Inventory spreadsheet setup |
| templates.data-spreadsheets.service2.body | I can help with inventory spreadsheet setup. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.shop-admin | Online shop administration |
| templates.shop-admin.job1.title | Help with online order processing |
| templates.shop-admin.job1.body | I need help with online order processing. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.shop-admin.service1.title | Online order processing |
| templates.shop-admin.service1.body | I can help with online order processing. We will agree the scope, required information and delivery date before work starts. |
| templates.shop-admin.job2.title | Help with delivery coordination |
| templates.shop-admin.job2.body | I need help with delivery coordination. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.shop-admin.service2.title | Delivery coordination |
| templates.shop-admin.service2.body | I can help with delivery coordination. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.documents | Documents |
| templates.documents.job1.title | Help with business document formatting |
| templates.documents.job1.body | I need help with business document formatting. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.documents.service1.title | Business document formatting |
| templates.documents.service1.body | I can help with business document formatting. We will agree the scope, required information and delivery date before work starts. |
| templates.documents.job2.title | Help with proposal document preparation |
| templates.documents.job2.body | I need help with proposal document preparation. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.documents.service2.title | Proposal document preparation |
| templates.documents.service2.body | I can help with proposal document preparation. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.transcription | Transcription |
| templates.transcription.job1.title | Help with audio transcription |
| templates.transcription.job1.body | I need help with audio transcription. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.transcription.service1.title | Audio transcription |
| templates.transcription.service1.body | I can help with audio transcription. We will agree the scope, required information and delivery date before work starts. |
| templates.transcription.job2.title | Help with video transcription |
| templates.transcription.job2.body | I need help with video transcription. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.transcription.service2.title | Video transcription |
| templates.transcription.service2.body | I can help with video transcription. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.hr-admin | HR administration |
| templates.hr-admin.job1.title | Help with recruitment administration |
| templates.hr-admin.job1.body | I need help with recruitment administration. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.hr-admin.service1.title | Recruitment administration |
| templates.hr-admin.service1.body | I can help with recruitment administration. We will agree the scope, required information and delivery date before work starts. |
| templates.hr-admin.job2.title | Help with staff onboarding documents |
| templates.hr-admin.job2.body | I need help with staff onboarding documents. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.hr-admin.service2.title | Staff onboarding documents |
| templates.hr-admin.service2.body | I can help with staff onboarding documents. We will agree the scope, required information and delivery date before work starts. |
| taxonomy.subcategories.project-coordination | Project coordination |
| templates.project-coordination.job1.title | Help with project progress tracking |
| templates.project-coordination.job1.body | I need help with project progress tracking. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.project-coordination.service1.title | Project progress tracking |
| templates.project-coordination.service1.body | I can help with project progress tracking. We will agree the scope, required information and delivery date before work starts. |
| templates.project-coordination.job2.title | Help with team reporting support |
| templates.project-coordination.job2.body | I need help with team reporting support. Please explain your approach, the information you need from me, and your proposed delivery date. |
| templates.project-coordination.service2.title | Team reporting support |
| templates.project-coordination.service2.body | I can help with team reporting support. We will agree the scope, required information and delivery date before work starts. |
