# V1-P4 · Marketplace: Services, Jobs, Proposals, Discovery, Concierge

> **Version:** V1 (MVP / prototype) · **Status:** ⬜ Not started · **Lanes:** L-SRV, L-JOB, L-DIS
>
> - Driver: [00-DRIVER.md](../00-DRIVER.md)
> - Data: [03-data-model.md](../03-data-model.md)
> - Payments interface: [V1-P3](V1-P3-payments-securepay.md)
> - Contracts interface: [V1-P5](V1-P5-contracts-workroom-messaging.md)
> - Copy: [07-copy-deck.md](../07-copy-deck.md)

---

## 1. Goal

Give GigWura both ways to buy:
1. **Packaged services** that a client can pick and pay for in minutes.
2. **Job posts** that receive free, capped proposals.

Make every freelancer and service findable with fast, transparent search and filters, and offer a manual **concierge** path for clients who would rather ask than browse.

### 1.1 Features in scope
- **Services:** SRV-01 to SRV-07.
- **Jobs:** JOB-01 to JOB-08.
- **Proposals:** PRP-01 to PRP-06. PRP-06 is the chat interview, which uses P5 messaging.
- **Discovery and concierge:** DIS-01 to DIS-05.
- **Public SEO basics:** supports DIS-11-lite. Only metadata and a sitemap; no programmatic landing pages.

### 1.2 Out of scope (do not build)
| Not in V1 | Feature IDs | Planned for |
|---|---|---|
| Service add-ons, FAQs, service templates library UI | SRV-08 to SRV-10 | V1.5 |
| Paid consultations | SRV-11 | V2 |
| AI job writer | JOB-09 | V1.5 |
| Screening questions | JOB-10 | V1.5 |
| Ghost-job auto-close beyond the simple nudge | JOB-11 full | V1.5 |
| Featured/urgent jobs, NDA jobs | JOB-12, JOB-13 | V2 |
| Favourites, saved searches, recommendations | DIS-06 to DIS-09 | V1.5 |
| AI matching | DIS-12 | V2 |
| Programmatic SEO landing pages | DIS-11 full | V1.5 |
| Proposal relevance sorting, spam ML | PRP-07, PRP-08 | V1.5 |
| AI proposal helper, bid insights, boosts | PRP-09 to PRP-12 | V2+ |

---

## 2. Dependencies, gates, lanes

### 2.1 Gates and dependencies
| Needed | For |
|---|---|
| **Contracts Freeze** (P0): service, job, proposal and concierge tables, enums, the RLS skeleton, the signed-upload helper `createSignedUpload()`, and the `notify()` stub | All backend tasks (they can start in W1 if the Lead assigns them early) |
| **Design Gate** | Every ⏳ task |
| **Payments Gate** (P3 T31) | Service checkout (T07), the end-to-end part |
| P1 profiles and the `freelancer_profiles.published` logic | Talent search, snapshots |
| P5 contracts and messaging interfaces (§4) | "Continue" on a service, "Hire" on a proposal, "Message" |

### 2.2 Lanes and owned directories (00 §3.2)

| Lane | Owns | Tasks |
|---|---|---|
| **L-SRV** | `apps/web/src/app/(app)/services/**`, `apps/web/src/app/(public)/s/**`, `packages/server/src/services/**`, `apps/web/src/server/services/**` | T01 to T08 |
| **L-JOB** | `apps/web/src/app/(app)/jobs/**`, `apps/web/src/app/(public)/j/**`, `packages/server/src/{jobs,proposals}/**`, `apps/web/src/server/{jobs,proposals}/**` | T09 to T17 |
| **L-DIS** | `apps/web/src/app/(public)/{browse,search}/**`, `packages/server/src/{search,concierge}/**`, `apps/web/src/server/{search,concierge}/**`, plus (proposed) `apps/web/src/app/(public)/{page.tsx,how-ranking-works,concierge}/**`, `apps/web/src/app/{sitemap.ts,robots.ts}` | T18 to T27 |
| Lead | T28 (phase gate) | |

> The three lanes run **in parallel** in W2. Their backend tasks (T01 to T04, T09 to T13, T18, T19, T24) can start before the Design Gate if the Lead has capacity, because they only touch `packages/server` and server actions.
>
> Each lane adds **new** migrations named `YYYYMMDDHHMM_<lane>_<what>.sql`, plus any new indexes, in its own PR.

---

## 3. Tasks

### Lane L-SRV · Services

- [ ] **V1-P4-T01 · Service draft CRUD and validation** · lane: L-SRV · features: SRV-01, SRV-02, SRV-03, SRV-04
  - **Do:**
    - Shared Zod schemas in `packages/shared/src/schemas/service.ts` (request them from the Lead if P0 didn't ship them). They must cover:
      - title 15–80 characters, description ≤ 1500
      - 1 to 3 tiers with ascending prices, delivery days 1–60, revisions 0–10, 1–8 features each
      - `billing: one_off | monthly`. For monthly, `delivery_days` means "first delivery within N days of the cycle start".
      - requirements ≤ 10 (text, choice or file)
      - gallery 1–4 items, tags ≤ 5
    - Clients write drafts directly under RLS (allowed columns only).
    - A `saveServiceDraft` server action also validates and normalises.
    - Enforce `min_milestone_pesewas` on every tier price.
    - Derive `min_price_pesewas` with a trigger.
  - **Accept:**
    - The owner can create and update a draft.
    - Another user can't.
    - The client can't set `status`, `stats`, `freelancer_snapshot` or `slug` directly (RLS + grants).
    - Invalid tiers are rejected with copy keys from `errors.service.*`.
  - **Test:** `service-schema.test.ts`; RLS `supabase/tests/rls/services.test.ts` (owner, other user, anon, published read).
  - **Refs:** [03 §2.4](../03-data-model.md#24-marketplace), [03 §4](../03-data-model.md#4-rls-and-grants-matrix).

- [ ] **V1-P4-T02 · Slug, snapshots and search vector** · lane: L-SRV · features: SRV-01
  - **Do:**
    - **Slug.** On first submit, generate it from the title plus a 4-character suffix (`monthly-bookkeeping-k3x9`). It never changes after publishing; titles can change.
    - **Freelancer snapshot.** `refreshServiceSnapshots(freelancerId)` copies the display name, handle, avatar, region, badges, rating and availability into `freelancer_snapshot`. It is called by P1 on profile change, by P6 on review publish, and by the nightly `refresh_snapshots` task.
    - **Search vector.** Maintain `search` with a **trigger**, not a generated column, because `array_to_string` on `tags` is not immutable:
      ```sql
      create or replace function services_search_update() returns trigger language plpgsql as $$
      begin
        new.search :=
          setweight(to_tsvector('english', coalesce(new.title,'')), 'A') ||
          setweight(to_tsvector('english', coalesce(array_to_string(new.tags,' '),'')), 'B') ||
          setweight(to_tsvector('english', coalesce(new.description,'')), 'C');
        return new;
      end $$;
      create trigger services_search_trg before insert or update of title, tags, description
        on services for each row execute function services_search_update();
      create index services_search_gin on services using gin (search);
      create index services_title_trgm on services using gin (title gin_trgm_ops);
      ```
  - **Accept:**
    - Slugs are unique and URL-safe.
    - A snapshot refresh updates every service of that freelancer.
    - A search vector exists for every row.
  - **Test:** `service-slug.test.ts`, `service-snapshot.test.ts` (integration).
  - **Refs:** [03 §1 Search](../03-data-model.md#1-conventions).

- [ ] **V1-P4-T03 · Service media uploads** · lane: L-SRV · features: SRV-01
  - **Do:**
    - **Upload flow.**
      - The client compresses each image: WebP, longest side 1600 px, quality 0.8. It also makes a 400 px thumbnail (`browser-image-compression` or a canvas).
      - The client requests signed upload URLs for both files from `/api/uploads/sign` (P0 helper). The path is fixed to `service-media/{serviceId}/{uuid}.webp`.
      - It uploads both files, then saves them to `gallery`.
    - **PDFs** (≤ 5 MB) are allowed as gallery items, with a generic thumbnail.
    - **Deleting** a gallery item removes both storage objects.
  - **Accept:**
    - Files above the limit are rejected on the client and by the bucket policy.
    - Only the service owner can get a signed URL for that `serviceId`.
    - There is no `next/image` optimisation on user uploads (02 §8.6).
  - **Test:** `uploads-sign.test.ts`; storage policy test `supabase/tests/rls/storage-service-media.test.ts`.
  - **Refs:** [02 §6.3](../02-architecture.md#63-other-controls), [02 §8](../02-architecture.md#8-cost-guardrails-set-up-in-p0-verified-in-p8).

- [ ] **V1-P4-T04 · Service status actions and moderation hand-off** · lane: L-SRV · features: SRV-07, VER-05
  - **Do:** Server actions:
    - `submitServiceForReview`. Guards:
      - The freelancer is `published` (approved and not suspended).
      - They have fewer than `max_published_services` published services.
      - The subcategory's `restricted_to` badge is held (e.g. `icag_practising` for statutory audit).
      - The profile contains no contact details (reuse P6 `detectContactInfo` from `packages/server/src/safety`; until P6 merges, use the P0 stub).
    - `pauseService`, `resumeService`, `archiveService`.
    - A significant edit (title, subcategory or tiers) on a published service creates a pending revision and moves it to `pending_review`. **V1 simplification:** the service is unpublished until it is re-approved, and the UI warns first.
    - `moderateService(serviceId, decision, reasonCodes, note)` for P7. Admin only. Writes `audit_logs`.
    - Notify the freelancer of the outcome.
  - **Accept:**
    - Every transition follows [03 §3.2](../03-data-model.md#32-service-service_status).
    - Illegal transitions throw `ILLEGAL_TRANSITION`.
    - A restricted subcategory without the badge gives `errors.service.restrictedCategory`.
  - **Test:** `service-status.test.ts` (each transition and guard).
  - **Refs:** [03 §3.2](../03-data-model.md#32-service-service_status), [05 §5](../05-identity-verification.md#5-credentials-icag-acca-cima-citg-cimg-manual-in-v1).

- [ ] **V1-P4-T05 · Service editor UI** · lane: L-SRV · features: SRV-01, SRV-02, SRV-03, SRV-04 · ⏳ Design Gate
  - **Do:** Build `(app)/services/new` and `(app)/services/[id]/edit` as a step flow:
    1. Overview: title, category, subcategory, tags.
    2. Pricing: a one-off or monthly toggle and a tier builder with "add tier" up to 3. Each tier shows a live "You receive" preview using P3's `FeeBreakdown` `freelancer` variant.
    3. Description.
    4. Requirements builder: add question, type, required, options.
    5. Gallery.
    6. Review and submit.
    - Drafts autosave after 800 ms of no typing and are offline tolerant (localStorage draft mirror).
    - All copy comes from 07 under `services.editor.*`.
  - **Accept:**
    - A service can be created and submitted on a 360 px screen using one thumb.
    - Validation errors appear inline.
    - "You receive" matches `releaseBreakdown`.
  - **Test:** Playwright `e2e/service-editor.spec.ts`; part of `e2e/j1-freelancer-onboarding.spec.ts` (publish a 3-tier service).
  - **Refs:** [01 §5 J1](../01-product-requirements.md#5-core-user-journeys-v1-acceptance).

- [ ] **V1-P4-T06 · My services dashboard UI** · lane: L-SRV · features: SRV-01, SRV-07 · ⏳ Design Gate
  - **Do:** Build `(app)/services`. It lists the freelancer's services with:
    - a status chip
    - the moderation reason when the status is `changes_requested`
    - pause/resume/archive actions
    - order count and rating
    - a "Create service" button, disabled at the limit with a reason
  - **Accept:**
    - Every status shows correctly.
    - The `changes_requested` reasons render from copy keys.
  - **Test:** Playwright `e2e/my-services.spec.ts`.
  - **Refs:** T04.

- [ ] **V1-P4-T07 · Public service page and "Continue to pay"** · lane: L-SRV · features: SRV-01, SRV-02, SRV-05, PAY-09 · ⏳ Design Gate
  - **Do:** Build `(public)/s/[slug]`, server-rendered with ISR (`revalidate: 300`). It shows:
    - the gallery
    - a tier picker as tabs: price, delivery, revisions, features
    - the freelancer card: avatar, badges, region, languages, rating, response time
    - a reviews snippet (P6 data; use an empty state until P6 merges)
    - a "How SecurePay protects you" explainer (P3)
    - a "Request a custom quote" link (SRV-05), which opens a pair conversation with the context `{ service_id }` via P5 `getOrCreatePairConversation`

    **Continue flow:**
    1. Sign in if needed, then return to the same tier.
    2. Call P5's `createServiceOrder({ clientId, serviceId, tierKey })`. This creates the contract and the first milestone (or cycle 1) in `awaiting_funding`.
    3. Open P3's `CheckoutSheet` for that milestone.
    4. On `funded`, redirect to the requirements step (T08) if the service has requirements, otherwise to the Workroom.

    **Rules:**
    - A freelancer cannot buy their own service.
    - Paused or archived services return 404, or "unavailable" for past buyers.
  - **Accept:**
    - LCP ≤ 2.5 s on Fast 3G (02 / 01 §7).
    - The total shown before payment equals `fundingBreakdown`.
    - Retrying after a cancelled checkout reuses the same contract. It never creates a duplicate order: `createServiceOrder` is idempotent per `(clientId, serviceId, tierKey)` while an unfunded order is open.
  - **Test:** Playwright `e2e/j2-buy-package.spec.ts` (browse → pick tier → pay with mock MoMo → funded); `service-page.perf.spec.ts` (Lighthouse CI budget).
  - **Refs:** [04 §5](../04-securepay-payments.md#5-collection-flow-funding-a-milestone), §4 interfaces below.

- [ ] **V1-P4-T08 · Requirements form after payment** · lane: L-SRV · features: SRV-04 · ⏳ Design Gate
  - **Do:** Build `(app)/orders/[contractId]/requirements`. It renders the service's requirement questions, including file uploads to `contract-files/{contractId}/requirements/*`. Submitting calls P5's `submitRequirements(contractId, answers)`, which moves the contract `awaiting_requirements → active` and starts the delivery clock.
    - Show the deadline (`requirements_deadline_days`) and the copy for "your money is safe until you submit".
    - A reminder notification is sent on day 2 and day 5. P5 schedules these with `requirements_deadline`.
  - **Accept:**
    - Required questions are enforced.
    - Only the client can submit.
    - The freelancer sees the answers in the Workroom.
  - **Test:** part of `e2e/j2-buy-package.spec.ts`.
  - **Refs:** [03 §3.6](../03-data-model.md#36-contract-contract_state).

### Lane L-JOB · Jobs and proposals

- [ ] **V1-P4-T09 · Job draft CRUD, templates and status actions** · lane: L-JOB · features: JOB-01 to JOB-04, JOB-06, JOB-07
  - **Do:**
    - **Validation.** Zod schema `packages/shared/src/schemas/job.ts`:
      - title 10–100 characters, description 50–5000
      - the chosen subcategory must belong to the category
      - `budget_kind` must be consistent with `contract_type` (monthly ↔ monthly)
      - min ≤ max, and min ≥ `min_milestone_pesewas`
    - **Templates.** Load them from `templates` (kind `job`) and prefill the draft.
    - **Server actions:**
      - `submitJob`: draft → pending_review. Contact-info check on the description; auto-reject obvious scam patterns using P6's `safety.scanJobText`, with a P0 stub.
      - `moderateJob` (admin, for P7): pending_review → open or rejected. Sets `published_at`, `proposal_cap = limits.proposal_cap_per_job` and `client_snapshot`.
      - `closeJob`, `markJobFilled`, `cancelJob`.
      - Any job close moves its open proposals to `closed` (03 §3.4).
    - **Activity tracking.** Every client action updates `last_client_activity_at`.
    - **V1 auto-approval.** Jobs from clients with a verified phone and payment method go straight to `open` after the automatic checks, and are still listed in P7's moderation queue for after-the-fact review. Others wait for an admin. Record this as D-020, pending Lead approval.
  - **Accept:**
    - Every transition follows [03 §3.3](../03-data-model.md#33-job-job_status).
    - Anon sees only `open` + `public` jobs.
    - The client can't set `proposal_count` or `proposal_cap`.
  - **Test:** `job-schema.test.ts`, `job-status.test.ts`; RLS `jobs.test.ts` (anon, owner, invitee, other).
  - **Refs:** [03 §2.4](../03-data-model.md#24-marketplace).

- [ ] **V1-P4-T10 · Job invites** · lane: L-JOB · features: JOB-04, JOB-05
  - **Do:**
    - `inviteToJob(jobId, freelancerId, source)`. Allowed from:
      - a freelancer profile ("Invite to a job" picker)
      - search results
      - a concierge shortlist (source `concierge`, used by T24)
    - Invite-only jobs are readable by invitees through RLS.
    - Notify the freelancer, who gets a "You were invited" badge on the job.
    - Invited freelancers' proposals **do not count** against their monthly allowance, but still count against the job cap.
  - **Accept:**
    - Invites are deduplicated.
    - A freelancer who isn't approved can't be invited.
    - The invitee can read an invite-only job; others can't.
  - **Test:** `job-invites.test.ts`; RLS `job_invites.test.ts`.
  - **Refs:** [03 §2.4](../03-data-model.md#24-marketplace).

- [ ] **V1-P4-T11 · Submit proposal with allowance and cap** · lane: L-JOB · features: PRP-01, PRP-02, PRP-03, JOB-08
  - **Do:** `submitProposal(freelancerId, jobId, input)` runs in **one transaction**:
    1. Lock the job row (`for update`) and assert `status = 'open'` and `proposal_count < proposal_cap`.
    2. Assert the freelancer is `published`, not suspended, not blocked by the client, and holds any restricted badge.
    3. Unless they were invited, upsert `proposal_allowances(user_id, period)` and assert `used < limit`, then increment.
    4. Insert the proposal (unique `(job_id, freelancer_id)`), computing `fee_preview` with `releaseBreakdown` and the current `platform_fee_bps`.
    5. Increment `jobs.proposal_count`.
    6. Notify the client.
    - Validation: pricing kind matches `contract_type`; milestone amounts each ≥ `min_milestone_pesewas`, 1 to 6 milestones.
    - Scan the cover letter with `detectContactInfo`; mask it and log a safety event.
    - Add a `reset_allowances` task handler that runs monthly (the sweeper creates the next run). Its real effect is just creating the new period row lazily, so the reset is implicit in the `period` key. It also deletes rows older than 3 months.
  - **Accept:**
    - 26 concurrent submits on a job with cap 25 produce exactly 25 proposals.
    - The 31st proposal of the month gives `errors.proposal.allowanceUsed`.
    - Withdrawing does **not** refund the allowance (anti-gaming). Record this in 01 decisions through the Lead.
  - **Test:** `submitProposal.test.ts` (cap race with `Promise.all`, allowance, invite exemption, restricted badge, blocked); RLS `proposals.test.ts`.
  - **Refs:** [01 D-007](../01-product-requirements.md#2-decisions-log), [03 §3.4](../03-data-model.md#34-proposal-proposal_status).

- [ ] **V1-P4-T12 · Proposal management actions** · lane: L-JOB · features: PRP-04, PRP-05, PRP-06
  - **Do:**
    - **Client actions:** `shortlistProposal`, `declineProposal(reason)`, which notifies the freelancer with the reason copy.
    - **Freelancer actions:** `editProposal` (only while `submitted` or `shortlisted`, and the job is open) and `withdrawProposal`.
    - **Message:** opens a pair conversation through P5 `getOrCreatePairConversation(clientId, freelancerId, { job_id, proposal_id })`. This covers the PRP-06 chat interview.
    - **Hire:** calls P5 `createOfferFromProposal(proposalId, terms)`. Terms are prefilled from the proposal pricing, using the 50/50 milestone template when the proposal has a single amount.
    - **Exposed for P5:** `markProposalHired(tx, proposalId)`. P5 calls it inside the offer-acceptance transaction. Afterwards the client is asked "Mark job as filled?", which calls `markJobFilled`.
  - **Accept:**
    - Every transition follows 03 §3.4.
    - Declined proposals show the reason to the freelancer.
    - Hire opens the offer composer with the proposal values.
  - **Test:** `proposal-actions.test.ts`; part of `e2e/j3-job-hire.spec.ts`.
  - **Refs:** §4 interfaces.

- [ ] **V1-P4-T13 · Stale job nudge** · lane: L-JOB · features: JOB-08 (lite)
  - **Do:** Add a `stale_job_nudge` task scheduled at `published_at + job_stale_days`, and rescheduled whenever the client acts.
    - It notifies the client: "Still hiring? Close this job or keep it open."
    - After 2 nudges with no response, it closes the job and closes its open proposals with the reason `job_expired`.
    - Freelancers see an "Active client" indicator if `last_client_activity_at` is within 7 days.
  - **Accept:**
    - The task reschedules after client activity.
    - A job with no response closes automatically after the second nudge.
  - **Test:** `staleJob.test.ts`.
  - **Refs:** research anti-pattern #1.

- [ ] **V1-P4-T14 · Post a job UI** · lane: L-JOB · features: JOB-01 to JOB-06 · ⏳ Design Gate
  - **Do:** Build `(app)/jobs/new`:
    1. Template picker for common SME needs, plus "Start from scratch".
    2. Title and description, with tips from 07 `jobs.post.tips.*`.
    3. Category and skills.
    4. Contract type and budget: fixed, range or monthly. Show typical GHS ranges as placeholder hints from 07 marked "guide only".
    5. Timeline and experience level.
    6. Visibility, location and language preference.
    7. Attachments, which go to the private `job-attachments` bucket.
    8. Review.
    - Autosave drafts.
    - Show a 50/50 milestone explainer for fixed budgets.
  - **Accept:**
    - A job can be posted from a template in under 2 minutes on mobile.
    - Moderation or auto-open status is shown afterwards.
  - **Test:** Playwright `e2e/post-job.spec.ts`; part of `e2e/j3-job-hire.spec.ts`.
  - **Refs:** T09.

- [ ] **V1-P4-T15 · Client job page with proposals** · lane: L-JOB · features: PRP-04 · ⏳ Design Gate
  - **Do:** Build `(app)/jobs/[id]`:
    - Job summary and status actions: close, fill, cancel.
    - Proposal list, 25 per page, with tabs All / Shortlisted / Declined.
    - Each card shows the freelancer snapshot, price, timeline and a cover letter excerpt.
    - Actions: shortlist, decline with a reason sheet, message, hire.
    - "Invite freelancers", which links to talent search pre-filtered by category.
  - **Accept:**
    - Actions update optimistically and reconcile.
    - Only the job's client can view the page.
  - **Test:** part of `e2e/j3-job-hire.spec.ts`.
  - **Refs:** T12.

- [ ] **V1-P4-T16 · Freelancer job feed, job detail and proposal form** · lane: L-JOB · features: JOB-01, PRP-01, PRP-02, PRP-03 · ⏳ Design Gate
  - **Do:**
    - **Job feed** at `(app)/jobs/find`: open public jobs plus jobs the freelancer is invited to. Filters: category, budget, contract type, region, language. Sort: newest or budget. Uses L-DIS's `searchJobs`.
    - **Public job page** `(public)/j/[id]`, read-only for anon, with "Sign in to apply".
    - **Proposal form:**
      - Cover letter with a character counter.
      - Pricing: milestone editor, default 50/50, or a monthly amount.
      - A live **"You'll receive GH₵ X after fees"** preview (PRP-03).
      - Attachments.
      - Allowance counter ("12 of 30 proposals left this month") and a cap indicator ("18 of 25 proposals received").
  - **Accept:**
    - The form is disabled with the right copy when the cap is reached, the allowance is used up, or the user isn't approved.
    - The fee preview equals the server's `fee_preview`.
  - **Test:** part of `e2e/j3-job-hire.spec.ts`; `e2e/proposal-limits.spec.ts`.
  - **Refs:** T11.

- [ ] **V1-P4-T17 · My proposals UI** · lane: L-JOB · features: PRP-05 · ⏳ Design Gate
  - **Do:** Build `(app)/proposals`:
    - Tabs: Active, Shortlisted, Hired, Archived (declined, withdrawn, closed).
    - Edit and withdraw actions.
    - The decline reason is shown when present.
  - **Accept:** Statuses match the server state.
  - **Test:** `e2e/my-proposals.spec.ts`.
  - **Refs:** T12.

### Lane L-DIS · Discovery, search, concierge, SEO

- [ ] **V1-P4-T18 · Search functions (FTS, trigram and filters)** · lane: L-DIS · features: DIS-02, DIS-03, DIS-04
  - **Do:**
    - **Freelancer search vector.** Maintain `freelancer_profiles.search` with a trigger, in the same pattern as T02. Weights: headline A, skills and tools B, bio C. Do the same for `jobs.search`: title A, skills B, description C.
    - **Search functions** in `packages/server/src/search/`: `searchServices`, `searchFreelancers` and `searchJobs`. They run as parameterised Drizzle SQL on the server only, and anon results come from SSR. Example:
      ```sql
      -- searchServices($q, $category, $sub, $minPrice, $maxPrice, $maxDelivery, $minRating, $verified, $badge, $lang, $region, $available, $sort, $limit, $offset)
      with q as (select case when $1 = '' then null else websearch_to_tsquery('english', $1) end as tsq)
      select s.id, s.slug, s.title, s.min_price_pesewas, s.gallery->0 as cover, s.freelancer_snapshot, s.stats,
             fp.ranking_score,
             case when q.tsq is null then 0 else ts_rank_cd(s.search, q.tsq) end as text_rank
      from services s
      join freelancer_profiles fp on fp.user_id = s.freelancer_id and fp.published
      cross join q
      where s.status = 'published'
        and (q.tsq is null or s.search @@ q.tsq or s.title % $1)                 -- trigram fallback for typos
        and ($2::text is null or s.category_id = $2)
        and ($3::text is null or s.subcategory_id = $3)
        and ($4::bigint is null or s.min_price_pesewas >= $4)
        and ($5::bigint is null or s.min_price_pesewas <= $5)
        and ($6::int is null or exists (select 1 from jsonb_array_elements(s.tiers) t where (t->>'delivery_days')::int <= $6))
        and ($7::numeric is null or (s.freelancer_snapshot->>'rating_avg')::numeric >= $7)
        and ($8::bool is null or fp.kyc_status = 'verified')
        and ($9::text is null or fp.badges @> jsonb_build_array(jsonb_build_object('type', $9)))
        and ($10::text is null or fp.languages @> jsonb_build_array(jsonb_build_object('code', $10)))
        and ($11::ghana_region is null or fp.region = $11)
        and ($12::bool is not true or fp.availability->>'status' <> 'away')
      order by
        case when $13 = 'relevance' then (0.6 * text_rank + 0.4 * fp.ranking_score) end desc nulls last,
        case when $13 = 'rating'    then (s.stats->>'rating_avg')::numeric end desc nulls last,
        case when $13 = 'price_low' then s.min_price_pesewas end asc,
        case when $13 = 'newest'    then s.published_at end desc,
        s.id
      limit $14 offset $15;
      ```
      Note that `fp.badges @> jsonb_build_array(jsonb_build_object('type', $9))` requires the stored badge objects to contain the key exactly. Keep it as-is, since jsonb containment matches a subset of keys.
    - **Typeahead.** `suggest(q)` returns the top 8 services and freelancers by `similarity(title, q)` and handle, plus category names. Debounce 250 ms on the client and require at least 2 characters.
    - Empty `q` falls back to a category and filter browse sorted by `ranking_score`.
  - **Accept:**
    - Typos still match: "bookeeping" finds "bookkeeping".
    - Every filter combination returns correct results against seed data.
    - p95 query time is ≤ 150 ms on the seeded 5k-service dataset locally.
    - Only published services from published freelancers ever appear.
  - **Test:** `search.test.ts` (filters matrix, typo, ranking order, unpublished exclusion); `search.bench.ts`.
  - **Refs:** [03 §5](../03-data-model.md#5-indexes-initial).

- [ ] **V1-P4-T19 · Transparent ranking score and new-freelancer exposure** · lane: L-DIS · features: DIS-04
  - **Do:**
    - **Compute** `freelancer_profiles.ranking_score` in [0, 1] with the published formula below. Recompute it on review publish, contract completion and profile change (event hooks that call `recomputeRanking(userId)`), and run a nightly full pass through the `refresh_snapshots` task.
      ```text
      R  = Bayesian rating = (C*m + n*r) / (C + n), with C = 5, m = platform mean rating (default 4.5), n = rating_count, r = rating_avg
      score = 0.40 * (R / 5)
            + 0.20 * min(1, ln(1 + completed_contracts) / ln(51))        -- volume, saturates at 50
            + 0.15 * response   where response = 1 if response_time_mins <= 60, linear down to 0 at 1440, 0.5 if unknown
            + 0.10 * on_time_rate (0.5 if unknown)
            + 0.10 * verified   where verified = 1 if kyc verified (+0 otherwise); +0.05 bonus if any credential badge (cap total at 1)
            + 0.05 * recency    where recency = 1 if last completed contract or profile update within 30 days, decays linearly to 0 at 180 days
      availability = 'limited' -> score * 0.95 ; 'away' -> excluded from browse/search
      ```
    - **New-freelancer exposure (DIS-10 lite, needed for fairness).** In relevance-sorted pages, positions 4 and 9 are reserved for verified freelancers with fewer than 3 completed contracts who match the query. They are rotated by a daily seed (`hashtext(user_id || current_date)`) and labelled "New on GigWura".
    - **No paid boosts.**
    - The formula constants live in `packages/shared/src/ranking.ts`, which the public page T23 reads so the docs never drift.
  - **Accept:**
    - The score is deterministic given the inputs.
    - Unit tests cover each component.
    - The exposure slots appear only when eligible matches exist.
  - **Test:** `ranking.test.ts`; `search.test.ts` (exposure slots).
  - **Refs:** research finding #9 (transparency).

- [ ] **V1-P4-T20 · Category and subcategory pages** · lane: L-DIS · features: DIS-01 · ⏳ Design Gate
  - **Do:** Build `(public)/browse/[category]` and `(public)/browse/[category]/[sub]` with ISR at 600 s. Each page has:
    - a hero and description (copy)
    - subcategory chips
    - top services
    - top freelancers
    - a "Post a job" CTA and a "Tell us what you need" concierge CTA
  - **Accept:**
    - All 3 categories and their subcategories from the seed render.
    - LCP ≤ 2.5 s on Fast 3G.
  - **Test:** `e2e/browse.spec.ts`; Lighthouse CI.
  - **Refs:** [research §7](../../GigWura-Feature-Research.md#7-category-taxonomy-for-the-three-verticals).

- [ ] **V1-P4-T21 · Search results UI with filters and sort** · lane: L-DIS · features: DIS-02, DIS-03, DIS-04 · ⏳ Design Gate
  - **Do:** Build `(public)/search`:
    - Tabs: Services and Freelancers.
    - Filters live in a bottom sheet on mobile and a sidebar on desktop. They are kept in URL search params so results are shareable and survive a back press.
    - Chips summarise the active filters and can be removed.
    - Sort select and "Load more" pagination (25 per page).
    - Typeahead in the header search.
    - Empty states link to the concierge.
    - Results are server-rendered for the first page.
  - **Accept:**
    - Each filter in DIS-03 works.
    - Back and forward navigation restores state.
    - Results are usable with JavaScript disabled for the first page, which helps Opera Mini basic mode.
  - **Test:** `e2e/search.spec.ts`.
  - **Refs:** T18.

- [ ] **V1-P4-T22 · Freelancer result card and talent browse** · lane: L-DIS · features: DIS-02, DIS-03 · ⏳ Design Gate
  - **Do:** Build `components/discovery/FreelancerCard.tsx` and `ServiceCard.tsx`, shared with other lanes:
    - **FreelancerCard:** avatar, name, headline, badges (Verified, ICAG, ACCA…), region, languages, rating, "from GH₵ X", availability, and an "Invite to job" action when the viewer is a client.
    - **Talent browse** at `(public)/browse/talent` with the same filters.
    - The public profile page `/f/[handle]` belongs to L-ONB (P1). L-DIS only links to it.
  - **Accept:**
    - Cards match the design.
    - Badges render only from server-granted badges.
  - **Test:** `FreelancerCard.test.tsx`; `e2e/search.spec.ts`.
  - **Refs:** [03 §2.1](../03-data-model.md#21-identity-and-accounts).

- [ ] **V1-P4-T23 · "How ranking works" public page** · lane: L-DIS · features: DIS-04 · ⏳ Design Gate
  - **Do:** Build `(public)/how-ranking-works`.
    - Plain-language explanation of each ranking component and its weight, read from `packages/shared/src/ranking.ts`.
    - The new-freelancer slots.
    - "No paid boosts".
    - "How to improve your ranking" tips.
    - Copy comes from 07 `ranking.*`.
  - **Accept:**
    - The weights on the page equal the constants in code (a test imports both).
  - **Test:** `ranking-page.test.tsx`.
  - **Refs:** T19.

- [ ] **V1-P4-T24 · Concierge backend** · lane: L-DIS · features: DIS-05
  - **Do:**
    - **`createConciergeRequest(input)` server action:**
      - Works signed in or as a guest. Guests need a name and a phone or email, plus a CAPTCHA token (Turnstile) and a rate limit of 3 per day per IP and per phone.
      - Inserts the request with `status: 'new'` and notifies the ops channel. The ops notification is an email to `OPS_EMAIL` plus an in-app admin notification.
      - Returns a reference code.
    - **Admin APIs for P7:**
      - `assignConcierge`
      - `addToShortlist` (approved freelancers only)
      - `sendShortlist(requestId)`: sets `status: 'sent'` and notifies the client (`concierge_shortlist`) with a link to `/concierge/[id]`. If the client has an open job, it also creates `job_invites` with source `concierge` through T10.
      - `markConciergeHired` and `closeConcierge`.
      - Each one writes to `audit_logs`.
    - **Client view backend:** `getConciergeRequest(id)`, readable by the owner only.
    - **Hand-off:** the client can message a shortlisted freelancer, which opens a pair conversation, or request an offer, which uses P5's `requestCustomOffer` or a message with context. A hire via a concierge offer sets the contract source to `concierge`.
  - **Accept:**
    - Guest requests work without an account.
    - The shortlist only accepts published freelancers.
    - Every admin action is audited.
  - **Test:** `concierge.test.ts`; RLS `concierge_requests.test.ts`; `e2e/j6-concierge.spec.ts` (with P7 UI once it lands; until then, drive the admin APIs directly).
  - **Refs:** [01 D-010](../01-product-requirements.md#2-decisions-log), [03 §2.4](../03-data-model.md#24-marketplace).

- [ ] **V1-P4-T25 · Concierge UI** · lane: L-DIS · features: DIS-05 · ⏳ Design Gate
  - **Do:** Build `(public)/concierge`, the "Tell us what you need" form:
    - need, category (optional), budget hint, timeline hint, contact preference
    - a **WhatsApp deep link**: `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(prefilled)}`. The prefilled text is the request summary and reference code, with no personal data beyond what the user typed.
    - Confirmation screen with the reference code.

    Also build `(app)/concierge/[id]`, which shows the shortlist with FreelancerCards and Message / Request offer actions.
  - **Accept:**
    - The form submits on 2G-like throttling.
    - The WhatsApp link opens with the summary.
    - The shortlist page is reachable from the notification.
  - **Test:** `e2e/j6-concierge.spec.ts`.
  - **Refs:** T24, [07 copy](../07-copy-deck.md).

- [ ] **V1-P4-T26 · Public SEO basics** · lane: L-DIS · features: DIS-11 (lite)
  - **Do:** Next.js `generateMetadata` for the landing page, category, service, job and profile pages:
    - title, description, canonical, and Open Graph tags
    - static OG image templates via `opengraph-image.tsx`, using text and the logo only so they are cheap
    - `app/sitemap.ts` for published services, open public jobs, published profiles and categories, paginated at 5k URLs
    - `robots.ts` disallowing `/(app)`, `/admin` and `/api`
    - JSON-LD: `Service` with an `Offer` in GHS for services, `Person` for profiles, and `JobPosting` for public jobs, with `salaryCurrency: GHS`
  - **Accept:**
    - The Lighthouse SEO score is ≥ 95 on public pages.
    - The sitemap excludes unpublished and invite-only items.
  - **Test:** `seo.test.ts` (sitemap contents); Lighthouse CI.
  - **Refs:** [02 §4](../02-architecture.md#4-repository-layout).

- [ ] **V1-P4-T27 · Landing page** · lane: L-DIS · features: DIS-01, DIS-05 · ⏳ Design Gate
  - **Do:** Build `(public)/page.tsx`, the home page:
    - brand line, search box with typeahead, and the 3 category tiles
    - "How it works" for clients and freelancers
    - a SecurePay trust strip (P3 explainer copy), with no use of "escrow"
    - featured services: top ranking per category
    - "Tell us what you need" CTA
    - "Become a freelancer" CTA
    - the footer is shared with P8's legal pages
    - ISR at 600 s

    > The landing page was not listed in any phase. This task assigns it to L-DIS and the Lead must confirm.
  - **Accept:**
    - LCP ≤ 2.5 s on Fast 3G.
    - JavaScript ≤ 180 KB gzipped.
    - All copy comes from 07 `landing.*`.
  - **Test:** `e2e/landing.spec.ts`; Lighthouse CI.
  - **Refs:** [01 §7](../01-product-requirements.md#7-non-functional-requirements).

### Phase gate

- [ ] **V1-P4-T28 · Marketplace phase verification** · lane: Lead · features: all P4
  - **Do:**
    1. Merge L-SRV, L-JOB and L-DIS in dependency order (00 §3.3).
    2. Run the J2 browse-to-funded part, the J3 post-to-offer part and J6 end to end against local Supabase with the Paystack mock.
    3. Run the search benchmark on the seeded data.
    4. Run the Lighthouse budgets for the landing, category, search and service pages on Fast 3G.
    5. Record the results in the 00 §8 progress log.
  - **Accept:** Every exit criterion in §5 is ticked.
  - **Test:** `e2e/j2-buy-package.spec.ts`, `e2e/j3-job-hire.spec.ts`, `e2e/j6-concierge.spec.ts`, `pnpm lhci`.
  - **Refs:** [00 §6.2](../00-DRIVER.md#62-phase-dod).

---

## 4. Interfaces (P4 ↔ P5 and P3)

| Direction | Function | Owner | Notes |
|---|---|---|---|
| P4 → P5 | `createServiceOrder({ clientId, serviceId, tierKey }) → { contractId, firstMilestoneId }` | **P5** contracts service | Creates the contract (`source: 'service'`, state `awaiting_requirements` if the service has required questions, otherwise `active`), snapshots the fees, and creates milestone 1 or cycle 1 in `awaiting_funding`. Idempotent while an unfunded order exists for the same tuple. |
| P4 → P5 | `submitRequirements(contractId, answers, userId)` | **P5** | `awaiting_requirements → active` |
| P4 → P5 | `createOfferFromProposal(proposalId, terms, clientId) → { offerId }` | **P5** | Offer source `proposal` |
| P4 → P5 | `getOrCreatePairConversation(userA, userB, context) → { conversationId }` | **P5** messaging (L-MSG) | Used for Message, Request quote and the concierge hand-off |
| P4 → P5 | `requestCustomOffer(...)` (optional V1; can be a system message) | **P5** | Concierge "Request offer" |
| P5 → P4 | `markProposalHired(tx, proposalId)` | **P4** (L-JOB) | Called inside the offer-acceptance transaction |
| P5 → P4 | `markJobFilled(jobId, clientId)` | **P4** | Client prompt after a hire |
| P4 → P3 | `CheckoutSheet`, `FeeBreakdown`, `releaseBreakdown`, `GET /api/config/public` | **P3** | Checkout and fee previews |
| P4 → P6 | `detectContactInfo(text)`, `scanJobText(text)` | **P6** (L-TRUST) in `packages/server/src/safety` | P0 provides stubs |
| P1 / P6 → P4 | `refreshServiceSnapshots(freelancerId)`, `recomputeRanking(userId)` | **P4** | Called on profile, review and contract events |
| P4 → P7 | `moderateService`, `moderateJob`, concierge admin APIs | **P4** | P7 builds the queues and screens |

---

## 5. Exit criteria

- [ ] All tasks T01 to T28 are ticked.
- [ ] RLS tests pass for `services`, `jobs`, `job_invites`, `proposals`, `concierge_requests` and the storage buckets `service-media` and `job-attachments`.
- [ ] The proposal cap race test proves no overshoot. The allowance limits are enforced.
- [ ] Search returns correct results for every filter, and handles typos. p95 is ≤ 150 ms on the seed data.
- [ ] The ranking formula is shown on the public page and matches the code (test).
- [ ] The J2 path works from browse to `funded` (mock Paystack). The J3 path works from posting a job to an offer being sent. J6 passes end to end.
- [ ] Lighthouse on Fast 3G: landing, category, search and service pages have LCP ≤ 2.5 s, JS ≤ 180 KB gz and SEO ≥ 95.
- [ ] No `TODO_COPY.` keys remain in P4 routes.
- [ ] The status board and progress log are updated (00 §7, §8).
