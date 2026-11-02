# 03 · Data Model, State Machines and Row Level Security

> Part of the GigWura PRD set. Start at [00-DRIVER.md](00-DRIVER.md).
> **This is the contract between lanes.**
>
> - In P0 it is built as:
>   - the Drizzle schema in `packages/db`
>   - SQL migrations in `supabase/migrations`
>   - Zod schemas, enums and state-machine tables in `packages/shared`
> - The Lead owns changes. See [00 §3.3](00-DRIVER.md#33-merge-protocol-lead-only).

---

## 1. Conventions

- **Database:** Supabase Postgres, `public` schema, `snake_case` names.
- **Primary keys:** `id uuid primary key default gen_random_uuid()`, unless a table says otherwise.
- **Money:** `bigint` **pesewas**. Column names end in `_pesewas`, and every one has `check (col >= 0)`.
- **Rates:** `integer` basis points, with names ending in `_bps`.
- **Time:** `timestamptz` for instants, with names ending in `_at`. `date` for calendar days in Africa/Accra.
- **Audit columns:** every table has `created_at timestamptz not null default now()`. Mutable tables also have `updated_at`, maintained by the `set_updated_at()` trigger.
- **Enums:** Postgres `enum` types (§6) mirrored by TypeScript string unions in `packages/shared/src/enums.ts`. Adding a value is a migration (`alter type … add value`).
- **Who writes**, as marked against each table and column:
  - **S**: server only (service role, through Drizzle).
  - **C**: the authenticated client, through supabase-js under RLS. Columns are limited by `GRANT UPDATE (cols)`.
- **Snapshots:** `*_snapshot jsonb` columns hold denormalised display data for list views. Server triggers or services refresh them. They are never authoritative.
- **Search:** each searchable table has a `search tsvector` column with a GIN index. It is **maintained by a `BEFORE INSERT OR UPDATE` trigger**, not a generated column, because the weighted text includes arrays (`array_to_string` is not allowed in generated columns). `pg_trgm` GIN indexes on names and titles power typeahead.

---

## 2. Tables

### 2.1 Identity and accounts

**`users`** (1:1 with `auth.users`, created by the `on_auth_user_created` trigger)
| column | type | writer | notes |
|---|---|---|---|
| id | uuid PK, references auth.users on delete cascade | S | |
| display_name | text not null | C | |
| avatar_path | text | C | storage path `avatars/{id}/…` |
| email | text | S | mirrored from auth |
| phone_e164 | text unique | S | `+233XXXXXXXXX` |
| phone_verified_at | timestamptz | S | |
| is_client | boolean default false | S | set by the onboarding action |
| is_freelancer | boolean default false | S | |
| active_mode | user_mode not null default 'client' | C | |
| status | user_status not null default 'active' | S | `active`, `suspended`, `deleted` |
| suspension | jsonb | S | `{reason_code, message, at, by, appeal_contact}` |
| locale | text default 'en-GH' | C | |
| notification_prefs | jsonb not null default '{}' | C | `{email: {type: bool}, sms: {money_events: bool}}` |
| onboarding | jsonb not null default '{}' | S | `{client: 'started'|'done', freelancer: …}` |
| last_seen_at | timestamptz | S | |

**`client_profiles`** (PK `user_id` references users)
| column | type | writer |
|---|---|---|
| user_id | uuid PK | S (insert) |
| name, business_name | text | C |
| entity_type | entity_type not null | C. Values are `individual`, `sole_proprietor`, `company`, `ngo` and `government` (D-003). |
| industry | text | C |
| team_size | text | C |
| region | ghana_region not null | C |
| city | text | C |
| links | jsonb | C |
| verified_phone | boolean default false | S |
| verified_payment | boolean default false | S |
| stats | jsonb not null default '{}' | S. Holds `{hires, total_spent_pesewas, reviews_count, rating_avg, avg_approval_hours}`. |

**`freelancer_profiles`** (PK `user_id`)
| column | type | writer | notes |
|---|---|---|---|
| user_id | uuid PK | S | |
| handle | citext unique not null | C (only before approval), then S | `^[a-z0-9-]{3,30}$` |
| headline | text check (char_length ≤ 70) | C | |
| bio | text check (≤ 1200) | C | |
| region | ghana_region | C | |
| city | text | C | |
| languages | jsonb not null default '[]' | C | `[{code, level}]` |
| category_ids | text[] not null default '{}' | C | |
| subcategory_ids | text[] | C | |
| skills | text[] check (cardinality ≤ 15) | C | |
| tools | text[] check (≤ 15) | C | |
| hourly_guide_pesewas, project_from_pesewas, monthly_from_pesewas | bigint | C | |
| availability | jsonb not null default '{"status":"available"}' | C | `{status: available\|limited\|away, return_date?, message?}` |
| experience, education, certifications | jsonb default '[]' | C | Certifications are self-declared |
| application_status | application_status not null default 'draft' | S | |
| application | jsonb default '{}' | S | `{submitted_at, decided_at, decided_by, reasons[], note}` |
| kyc_status | kyc_status not null default 'none' | S | |
| kyc_verified_at | timestamptz | S | |
| badges | jsonb not null default '[]' | S | `[{type, granted_at, expires_at?}]` |
| published | boolean not null default false | S | `approved and not suspended` |
| stats | jsonb not null default '{}' | S | `{completed_contracts, rating_avg, rating_count, response_time_mins, on_time_rate, rehire_clients, active_contracts}` |
| ranking_score | numeric default 0 | S | Transparent formula; see [V1-P4](phases/V1-P4-marketplace.md) |
| search | tsvector (trigger) | S | Weighting: headline A, skills and tools B, bio C |

**`portfolio_items`** (C)
`id, user_id → freelancer_profiles, title, description, category_id, media jsonb [{path, kind: image|pdf, w, h, thumb_path}], link, sort_order, created_at`. A trigger limits each freelancer to 12 items.

**`payout_methods`** (S. The owner can read.)
`id, user_id, type payout_method_type (mobile_money|bank), bank_code text (Paystack code: MTN|VOD|ATL or a GHIPSS bank code), account_number_masked, account_number_hash (unique per type+hash), account_name, recipient_code, is_default boolean, verified_at, created_at`.

**`blocks`** (C insert/delete own)
`blocker_id, blocked_id, created_at`, PK (blocker_id, blocked_id).

**`proposal_allowances`** (S)
`user_id, period text (YYYY-MM), used int, limit int`, PK (user_id, period).

### 2.2 Verification

**`kyc_verifications`** (S. The owner reads safe columns through a view or server action.)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid | |
| provider | kyc_provider | `smileid` or `mock` |
| provider_job_id | text unique | Smile ID `job_id` |
| status | kyc_status | `initiated`, `pending`, `verified`, `failed`, `manual_review`, `expired` |
| result_code | text | Provider result or reason code |
| checks | jsonb | `{id_found, liveness_passed, face_match, name_match: exact\|partial\|none}` |
| verified_name | text | Name returned by the ID authority |
| masked_id_number | text | `GHA-*******12-3` |
| id_number_hash | text | HMAC(HASH_PEPPER, normalised ID). Unique where `status='verified'`, which blocks duplicate accounts. |
| attempt | int | |
| consent_at | timestamptz not null | |
| completed_at | timestamptz | |

> **NEVER stored:** card images, selfies, photo URLs, the full ID number or raw provider payloads. See [05](05-identity-verification.md).

**`credentials`** (C inserts with `status='submitted'`; S reviews)
`id, user_id, body credential_body (ICAG|ACCA|CIMA|CITG|CIMG), member_number, claims_practising_licence boolean, evidence_path, status credential_status (submitted|verified|rejected|expired), reviewed_by, reviewed_at, expires_at, note, created_at`.

### 2.3 Taxonomy, templates and configuration

**`categories`** (S; public read)
`id text PK ('accounting-finance'|'digital-marketing'|'admin-va'), slug, name_key, description_key, icon, sort_order`.

**`subcategories`** (S; public read)
`id text PK, category_id, slug, name_key, sort_order, restricted_to badge_type null, archived boolean default false` (for example `restricted_to = 'icag_practising'` for `statutory-audit`). Archived subcategories are hidden from pickers but keep existing listings valid.

**`templates`** (S; public read)
`id text PK, kind template_kind (job|service), subcategory_id, title_key, body jsonb`.

**`platform_config`** (S; single row `id = 1`; versioned)
| column | default |
|---|---|
| version | int, incremented on every change by a trigger |
| platform_fee_bps | 1000 |
| processing_fee_bps | 195 |
| timers | `{auto_approve_days: 5, clearance_days: 3, response_window_days: 3, review_window_days: 14, requirements_deadline_days: 7, retainer_notice_days: 7, offer_expiry_days: 7, job_stale_days: 21, application_target_hours: 48, dispute_decision_target_days: 7, funding_pending_verify_minutes: 5}` |
| limits | `{proposal_monthly_allowance: 30, proposal_cap_per_job: 25, max_published_services: 10, max_portfolio_items: 12, momo_single_payout_max_pesewas: 300000, transfer_min_pesewas: 1000, transfer_max_pesewas: 5000000, min_milestone_pesewas: 5000, max_milestone_pesewas: 5000000, sms_daily_cap: 300}` |
| flags | `{kyc_required_for_approval: true, auto_payout_enabled: true, concierge_enabled: true, maintenance_banner: null}` |
| updated_by, updated_at | |

`platform_config_history` (S) stores every previous version. Contracts snapshot `config_version`.

### 2.4 Marketplace

**`services`** (C while `status in ('draft','changes_requested')`; S otherwise)
| column | type | writer |
|---|---|---|
| id | uuid PK | |
| freelancer_id | uuid | S (insert sets it to `auth.uid()`) |
| status | service_status default 'draft' | S |
| title | text check 15..80 chars | C |
| slug | citext unique | S |
| category_id, subcategory_id | text | C |
| description | text ≤ 1500 | C |
| gallery | jsonb `[{path, kind, thumb_path}]`, 1..4 | C |
| tags | text[] ≤ 5 | C |
| billing | service_billing (one_off \| monthly) | C |
| tiers | jsonb, 1..3 `[{key: basic\|standard\|premium, name, summary, price_pesewas, delivery_days, revisions, features[]}]` | C. Validated by Zod and a check function. |
| requirements | jsonb `[{id, type: text\|choice\|file, prompt, required, options?}]` ≤ 10 | C |
| moderation | jsonb | S |
| stats | jsonb `{orders, rating_avg, rating_count}` | S |
| freelancer_snapshot | jsonb | S |
| min_price_pesewas | bigint | S, derived from the tiers for sorting and filtering |
| search | tsvector (trigger) | Weighting: title A, tags B, description C |
| published_at | timestamptz | S |

**`jobs`** (C while `status='draft'`; S otherwise)
`id, client_id, status job_status default 'draft', title, description, category_id, subcategory_id, skills text[], contract_type contract_type (milestones|monthly), budget_kind budget_kind (fixed|range|monthly), budget_min_pesewas, budget_max_pesewas, start_by date, duration_days int, experience_level experience_level, visibility job_visibility (public|invite_only), location_mode location_mode (remote|onsite_possible), location_region ghana_region, language_prefs text[], attachments jsonb, template_id, proposal_count int default 0 (S), proposal_cap int (S), client_snapshot jsonb (S), moderation jsonb (S), search tsvector (trigger), published_at, closed_at, last_client_activity_at`.

**`job_invites`** (S)
`job_id, freelancer_id, invited_by, source (client|concierge), created_at`, PK (job_id, freelancer_id).

**`proposals`** (S, through a server action that enforces the allowance and the cap)
`id, job_id, client_id, freelancer_id, status proposal_status default 'submitted', cover_letter text 50..2000, pricing jsonb ({kind:'milestones', milestones:[{title, amount_pesewas, due_in_days?}]} | {kind:'monthly', amount_pesewas}), timeline_days, attachments jsonb, fee_preview jsonb {platform_fee_bps, net_pesewas}, decline_reason decline_reason, freelancer_snapshot jsonb, created_at, updated_at`, with **unique (job_id, freelancer_id)**.

**`concierge_requests`** (C inserts, signed in or as a guest via a server action; S otherwise)
`id, client_id null, contact jsonb {name, phone_e164?, email?, prefers: whatsapp|call|email}, need text, category_id, budget_hint, timeline_hint, status concierge_status default 'new', shortlist jsonb [{freelancer_id, note}], assigned_to, internal_notes, created_at, updated_at`.

### 2.5 Offers, contracts and work

**`offers`** (S)
`id, client_id, freelancer_id, created_by party_role (client|freelancer), source contract_source (proposal|custom_offer|concierge), proposal_id, job_id, service_id, concierge_request_id, terms jsonb (ContractTerms below), status offer_status default 'sent', expires_at, responded_at, contract_id, created_at`.

```ts
type ContractTerms = {
  title: string; description: string; type: 'milestones' | 'monthly'; revisionsPerDelivery: number;
  milestones?: { title: string; description?: string; amountPesewas: number; dueDate?: string }[]; // 1..6, default 50/50 template
  monthly?: { amountPesewas: number; deliverables: string[]; firstCycleStartDate: string; noticeDays: number };
};
```

**`contracts`** (S; participants read)
| column | type |
|---|---|
| id | uuid PK |
| client_id, freelancer_id | uuid not null, check (client_id <> freelancer_id) |
| source | contract_source (service \| proposal \| custom_offer \| concierge) |
| service_id, tier_key, job_id, offer_id | nullable refs |
| title, description | text |
| type | contract_type |
| state | contract_state |
| requirements | jsonb `{answers:[{id, value, file_path?}], submitted_at, due_at}` |
| revisions_per_delivery | int |
| platform_fee_bps, processing_fee_bps, config_version | int (snapshot at creation) |
| client_entity_type | entity_type (snapshot, D-003) |
| value_pesewas, funded_pesewas, released_pesewas, refunded_pesewas | bigint default 0 |
| monthly | jsonb `{amount_pesewas, deliverables[], notice_days, cycle_count, next_cycle_start_date, paused_at, ends_after_cycle}` |
| current_milestone_id | uuid |
| ended_by | text; end_reason text |
| review_window_closes_at | timestamptz |
| started_at, completed_at, updated_at | timestamptz |

**`milestones`** (S)
`id, contract_id, seq int, kind milestone_kind (milestone|cycle), title, description, amount_pesewas check (>0), state milestone_state, cycle_start date, cycle_end date, due_date date, payment_id, funded_at, submitted_at, auto_approve_at, revisions_used int default 0, approved_at, approved_by approval_actor (client|auto|admin), released_at, released_to_freelancer_pesewas, platform_fee_pesewas, refunded_pesewas default 0, checklist jsonb, updated_at`, with **unique (contract_id, seq)**.

**`deliveries`** (S)
`id, contract_id, milestone_id, message, files jsonb [{path, name, size, mime}], links text[], status delivery_status (submitted|accepted|revision_requested), client_feedback, created_at, responded_at`.

**`contract_requests`** (S): cancellation and refund requests.
`id, contract_id, milestone_id, type request_type (cancel_contract|refund_milestone), amount_pesewas, requested_by, reason_code, note, status request_status default 'open', respond_by timestamptz, response jsonb {by, note, at}, dispute_id, created_at`.

**`contract_activity`** (S; append-only; participants read)
`id, contract_id, type activity_type, actor_id null, actor_role actor_role (client|freelancer|admin|system), payload jsonb, created_at`.

`activity_type` values:
- Contract lifecycle: `contract_created`, `requirements_submitted`, `contract_completed`, `contract_ended`.
- Milestones and delivery: `milestone_added`, `milestone_funding_started`, `milestone_funded`, `delivery_submitted`, `revision_requested`, `milestone_approved`, `milestone_auto_approved`, `milestone_released`.
- Refunds, requests and disputes: `refund_requested`, `refund_accepted`, `refund_declined`, `request_escalated`, `dispute_opened`, `dispute_decided`.
- Retainers: `cycle_opened`, `retainer_paused`, `retainer_resumed`, `retainer_cancelled`.
- Reviews: `review_submitted`.

### 2.6 Money (details in [04](04-securepay-payments.md))

**`payments`** (S; client and freelancer of the contract read)
`id, kind payment_kind (milestone_funding), contract_id, milestone_id, client_id, freelancer_id, amount_pesewas, processing_fee_pesewas, total_pesewas, reference text unique, attempt int, status payment_status default 'initialized', channel text, paystack_transaction_id text, paid_at, paystack_fees_pesewas, gateway_response, created_at, updated_at`.

**`refunds`** (S)
`id, payment_id, milestone_id, amount_pesewas, reason, paystack_refund_id, status refund_status (queued|pending|processing|processed|needs_attention|failed), requested_by, created_at, updated_at`.

**`payouts`** (S; owner reads)
`id, user_id, amount_pesewas check (>0), transfer_fee_pesewas, payout_method_id, recipient_code, reference text unique, trigger payout_trigger (auto|manual|admin_retry), status payout_status default 'queued', hold_reason, paystack_transfer_code, failure_reason, attempt int default 1, created_at, completed_at, updated_at`.

**`clearing_items`** (S)
`id, user_id, contract_id, milestone_id, amount_pesewas, available_at, status clearing_status (clearing|available), created_at`.

**`ledger_accounts`** (S)
`id text PK (for example 'cash:paystack', 'hold:{milestoneId}', 'wallet:{userId}:clearing'), kind account_kind (asset|liability|revenue|expense), balance_pesewas bigint not null default 0, updated_at`.

**`ledger_transactions`** (S)
`id uuid PK, idempotency_key text unique not null, type ledger_tx_type, refs jsonb, created_at`.

**`ledger_postings`** (S)
`id, transaction_id → ledger_transactions, account_id → ledger_accounts, debit_pesewas bigint default 0, credit_pesewas bigint default 0, check ((debit_pesewas = 0) <> (credit_pesewas = 0))`.
- A **deferred constraint trigger** checks that each transaction's debits equal its credits.
- A trigger updates `ledger_accounts.balance_pesewas`.
- A check stops wallet liability balances going negative.

**`wallets`** is a **view** over `ledger_accounts`. It exposes `user_id, in_securepay_pesewas, clearing_pesewas, available_pesewas, paid_out_lifetime_pesewas, earned_lifetime_pesewas`. The owner reads it through a `security_invoker` view with a matching policy, or through a server action.

**`receipts`** (S; related users read)
`id, number text unique ('GW-2026-000123', from a sequence), kind receipt_kind (payment|payout|refund), user_id, counterparty_name, lines jsonb [{label_key, amount_pesewas}], total_pesewas, contract_id, payment_id, payout_id, refund_id, client_entity_type, issued_at`.

### 2.7 Messaging and notifications

**`conversations`** (S; participants read)
- Columns: `id, kind conversation_kind (pair|contract), user_a uuid, user_b uuid (user_a < user_b), contract_id unique null, context jsonb {job_id?, service_id?, proposal_id?}, has_contract boolean default false, last_message jsonb {preview, sender_id, at}, unread jsonb {uid: n}, blocked_by uuid null, created_at, updated_at`.
- Constraints: unique (kind, user_a, user_b) where kind='pair'.

**`messages`** (S insert through the `send_message` action, which masks; participants read; Realtime enabled)
`id, conversation_id, sender_id, body text ≤ 4000, masked boolean default false, attachments jsonb, system jsonb {type, params}, created_at`.

**`message_reads`** (C upsert own row)
`conversation_id, user_id, last_read_at`, PK (conversation_id, user_id).

**`notifications`** (S insert; C updates `read_at` on own rows; Realtime enabled)
`id, user_id, type notif_type, title_key, body_key, params jsonb, href, read_at, created_at`.

**`notification_outbox`** (S)
`id, user_id, channel outbox_channel (email|sms), template text, params jsonb, status outbox_status (pending|sending|sent|failed|skipped), attempts int, last_error, send_after timestamptz, locked_at timestamptz, created_at, sent_at`. The drainer claims rows with `FOR UPDATE SKIP LOCKED`, sets `sending` and `locked_at`, and resets stale `sending` rows (older than 10 minutes) back to `pending`.

### 2.8 Trust

**`reviews`** (S; public read when `status='published'`; the reviewer reads their own sealed review)
`id, contract_id, reviewer_id, reviewee_id, direction review_direction (client_to_freelancer|freelancer_to_client), ratings jsonb, overall numeric(2,1), text 10..1000, status review_status (sealed|published|hidden), submitted_at, published_at, reply jsonb {text, at}, hidden_reason`, with **unique (contract_id, reviewer_id)**.
- Client rating freelancer: `{quality, communication, timeliness, value}`.
- Freelancer rating client: `{communication, clarity, payment_promptness}`.

**`disputes`** (S; participants read)
`id, contract_id, milestone_id, request_id, opened_by, against_id, reason_code, statement, evidence jsonb, response jsonb {statement, evidence, at}, state dispute_state, amount_pesewas, decision jsonb {outcome: release_full|refund_full|split, to_freelancer_pesewas, to_client_pesewas, rationale, decided_by, decided_at}, assigned_to, target_decision_at, created_at, updated_at`.

**`reports`** (C insert; S handles)
`id, reporter_id, target_type report_target (user|service|job|message|review), target_id, reason_code, details, status report_status (open|actioned|dismissed), action, handled_by, handled_at, created_at`.

**`safety_events`** (S)
`id, type safety_event_type (contact_info_masked|rate_limited|duplicate_id|duplicate_payout_method|suspicious_login|webhook_signature_failed), user_id, refs jsonb, detail jsonb, created_at`.

### 2.9 System

| Table | Purpose |
|---|---|
| `scheduled_tasks` (S) | `id, type task_type, run_at, ref_table, ref_id, dedupe_key text unique, status task_status (pending\|running\|done\|failed\|cancelled), attempts int, last_error, locked_at, created_at`. The sweeper takes due tasks with `select … where status='pending' and run_at <= now() order by run_at limit 50 for update skip locked`. |
| `webhook_events` (S) | `id, provider, dedupe_key text unique, event, received_at, processed_at, status, payload_hash`. Pruned after 30 days. |
| `rate_limits` (S) | `key text PK, tokens numeric, refilled_at`. Pruned after 30 days. |
| `admin_notes` (S; admin read and write) | `id, target_table, target_id, author_id, body, created_at`. Internal notes on users, contracts, disputes and so on. Never shown to users. |
| `audit_logs` (S, append-only) | `id, actor_id, scopes text[], action, target_table, target_id, before jsonb, after jsonb, reason, created_at` |
| `step_up_tokens` (S) | `id, user_id, purpose text (payout_method_change\|manual_payout\|account_deletion), token_hash, expires_at (10 min), used_at, created_at`. Issued after a fresh phone OTP. Each token is single-use. |
| `sms_log` (S) | `id, to_hash, template, provider, status, cost_estimate, created_at`. Used for the daily cap and cost tracking. The phone number is stored hashed only. |

---

## 3. State machines

These are implemented in `packages/shared/src/state/*.ts` as transition tables with guards. Services call `assertTransition(machine, from, to)`. Any transition not listed is illegal and raises `DomainError('ILLEGAL_TRANSITION')`. Server code updates state with a conditional `UPDATE … WHERE state = $from`, inside a transaction, after taking a row lock.

### 3.1 Freelancer application (`application_status`)
| From | To | Trigger | Guard |
|---|---|---|---|
| draft | submitted | The freelancer submits | The profile is complete: photo, headline, bio, at least 1 category, at least 3 skills, at least 1 language and at least 1 portfolio item. If `flags.kyc_required_for_approval` is set, `kyc_status` must be `pending`, `verified` or `manual_review`. |
| submitted | approved | Admin | `kyc_status = 'verified'`, or the admin overrides with a reason |
| submitted | changes_requested | Admin | At least 1 reason code |
| submitted | rejected | Admin | At least 1 reason code |
| changes_requested | submitted | The freelancer resubmits | Same guard as the first submission |

Approval sets `published = true` (when the user is not suspended) and grants the `verified_id` badge if KYC is verified.

### 3.2 Service (`service_status`)
`draft → pending_review → published | changes_requested`
`changes_requested → pending_review`
`published ⇄ paused`
`published | paused → archived`
`published → pending_review` when a significant field changes: title, subcategory or tiers.

### 3.3 Job (`job_status`)
`draft → pending_review → open | rejected`
`open → closed | filled | cancelled`
Proposals are accepted while `proposal_count < proposal_cap`. That is derived, not a separate state.

### 3.4 Proposal (`proposal_status`)
`submitted → shortlisted | declined | withdrawn | hired`
`shortlisted → declined | withdrawn | hired`
Every open proposal becomes `closed` when its job closes, is filled or is cancelled.

### 3.5 Offer (`offer_status`)
`sent → accepted | declined | withdrawn | expired`
Accepting an offer creates the contract in the same transaction.

### 3.6 Contract (`contract_state`)
| From | To | Trigger |
|---|---|---|
| (new) | awaiting_requirements | A service order whose service has required questions. The client pays at checkout, so milestone 1 is already `funding_pending` or `funded`. |
| (new) | active | An accepted offer, or a service order with no requirements |
| awaiting_requirements | active | The client submits the requirements |
| awaiting_requirements | cancelled | `requirements_deadline_days` passes. Any funded amount is refunded in full. |
| active | paused | Monthly contracts only. No new cycles open while paused. |
| paused | active | Resumed |
| active, paused | in_dispute | A dispute is opened |
| in_dispute | active, completed, ended | After the decision, depending on the remaining milestones |
| active | completed | Every milestone is `released`, `refunded`, `partially_refunded` or `cancelled`, and none are scheduled |
| active, paused | ended | An accepted cancel request, or the notice period has run out on a monthly contract, with no funded milestones outstanding |
| active, paused | cancelled | Nothing was ever funded and a cancel request was accepted, or an admin cancels |

### 3.7 Milestone or cycle (`milestone_state`)
| From | To | Trigger | Side effects |
|---|---|---|---|
| scheduled | awaiting_funding | One-off: the previous milestone is released. Monthly: the cycle start date arrives (task `open_cycle`). | Notify the client |
| awaiting_funding | funding_pending | The client starts checkout | Insert a `payments` row with reference `gw-ms-{id}-{attempt}` and schedule `verify_payment` at +5 min |
| funding_pending | funded | A verified `charge.success`, or a sweeper verify | Ledger **FUND**. Notify the freelancer. If the contract is `awaiting_requirements`, it stays there. |
| funding_pending | awaiting_funding | The payment failed or was abandoned | `payments.status` set to failed |
| funded | submitted | The freelancer submits a delivery | Set `auto_approve_at`. Schedule `auto_approve`, plus `remind_approval` on days 3 and 4. |
| submitted | revision_requested | The client requests a revision, which is allowed only while `revisions_used < revisions_per_delivery` | Cancel the auto-approve task |
| revision_requested | submitted | The freelancer resubmits | New `auto_approve_at` |
| submitted | released (via approved) | The client approves, or the `auto_approve` task fires | Ledger **RELEASE**. Insert a `clearing_items` row and schedule `clear_funds` at +`clearance_days`. One-off contracts: the next milestone moves to `awaiting_funding`. |
| funded, submitted, revision_requested | in_dispute | A dispute is opened | Cancel the timers |
| in_dispute | released, refunded, partially_refunded | The admin decision | Ledger **RELEASE** and/or **REFUND** |
| funded, submitted | refunded, partially_refunded | The freelancer accepts a refund request | Ledger **REFUND**, then a Paystack refund |
| scheduled, awaiting_funding | cancelled | The contract is cancelled or ended | none |

### 3.8 Payment (`payment_status`)
`initialized → pending → success | failed | abandoned`
`success → reversed` (a chargeback, handled by an admin)
Refunds are tracked in the `refunds` table. They do not change the payment's status.

### 3.9 Payout (`payout_status`)
`queued → processing → success | failed | reversed`
`queued → on_hold` when the payout method is unverified, the user is suspended or an admin hold is in place
`on_hold → queued` when an admin releases it
`failed | reversed → queued` on retry. A retry **reuses the same reference** if Paystack's status was inconclusive, and gets a new attempt reference if Paystack confirmed `failed` or `reversed`. See 04 §6.

### 3.10 Contract request (`request_status`)
`open → accepted | declined | withdrawn`
`open → escalated` when `respond_by` passes (task `escalate_request`). **Nothing is auto-accepted.** The case goes to an admin.
`declined → escalated` when the requester escalates, which opens a dispute
`accepted | escalated → resolved`

### 3.11 Dispute (`dispute_state`)
`open → awaiting_response → under_review → decided → closed`
If the other party doesn't respond within `response_window_days`, the dispute moves to `under_review` with a note.

### 3.12 Review (`review_status`)
`(none) → sealed → published` when the counterpart submits, or when `review_window_closes_at` passes (task `publish_reviews`)
`published → hidden` when an admin removes it with a reason

### 3.13 KYC (`kyc_status`)
`none → initiated → pending → verified | failed | manual_review`
`manual_review → verified | failed` by an admin
`failed → initiated` to retry. After 3 attempts in 24 hours the status becomes `manual_review`.

---

## 4. RLS and grants matrix

Notation: **R** = select, **I** = insert, **U** = update (only the listed columns via `GRANT UPDATE`), **D** = delete. "srv" means service role only: RLS is enabled with no policy for `authenticated` or `anon`.

| Table | anon | authenticated (own / participant) | Notes |
|---|---|---|---|
| users | none | R own; U (`display_name, avatar_path, active_mode, locale, notification_prefs`) own | Other users are seen only through public profile views |
| client_profiles | R safe columns via the `public_client_cards` view | R/U own (not `stats`, `verified_*`) | |
| freelancer_profiles | R where `published` (through the `public_freelancer_profiles` view, which excludes the application and KYC columns) | R own; U own for C columns. `handle` is updatable only while `application_status in ('draft','changes_requested')`, enforced by the policy plus a trigger. | |
| portfolio_items | R if the owner is published | R/I/U/D own | 12-item cap trigger |
| payout_methods | none | R own | srv write |
| blocks | none | R/I/D own (`blocker_id = auth.uid()`) | |
| kyc_verifications | none | none (status is mirrored on the profile) | srv |
| credentials | none | R own; I own with `status = 'submitted'` | |
| categories, subcategories, templates | R | R | srv write |
| platform_config | none | none | Server reads only. The public subset (fee rates, timers) goes through `/api/config/public`. |
| services | R where `status = 'published'` | R own; I own (`status = 'draft'`); U own C columns when `status in ('draft','changes_requested')` | |
| jobs | R where `status = 'open' and visibility = 'public'` | R own; R if invited (`job_invites`); I own draft; U own C columns while draft | |
| job_invites | none | R where the user is the freelancer or the job's client | srv write |
| proposals | none | R where `freelancer_id = auth.uid()` or `client_id = auth.uid()` | srv write |
| concierge_requests | none | R own | Inserted through a server action (guests too) |
| offers, contracts, milestones, deliveries, contract_requests, contract_activity | none | R participants (`auth.uid() in (client_id, freelancer_id)`, joined through the contract) | srv write |
| payments, refunds | none | R participants of the contract | srv |
| payouts, clearing_items | none | R own | srv |
| ledger_* | none | none | srv |
| wallets (view) | none | R own | |
| receipts | none | R own (`user_id`) | srv |
| conversations | none | R participants | srv write |
| messages | none | R participants (through the conversation) | srv insert. Realtime respects RLS. |
| message_reads | none | R/I/U own | |
| notifications | none | R own; U (`read_at`) own | Realtime |
| notification_outbox, scheduled_tasks, webhook_events, rate_limits, audit_logs, safety_events, sms_log | none | none | srv |
| reviews | R where `status = 'published'` | R own sealed (reviewer) | srv write |
| disputes | none | R participants | srv |
| reports | none | I own | srv handles |

**Storage buckets** (policies use `storage.foldername(name)`):

| Bucket | Public? | Path | Write | Read |
|---|---|---|---|---|
| `avatars` | public | `{userId}/…` | owner | anyone |
| `portfolio` | public | `{userId}/{itemId}/…` | owner | anyone. The file stays unlisted until the owner is published. |
| `service-media` | public | `{serviceId}/…` | service owner, through a signed upload URL | anyone |
| `contract-files` | private | `{contractId}/…` | participants, through a signed upload URL | participants, through signed URLs |
| `job-attachments` | private | `{jobId}/…` | job owner | owner, invitees and proposal authors, through signed URLs |
| `credentials` | private | `{userId}/…` | owner | admin (service role) only |
| `dispute-evidence` | private | `{disputeId}/…` | participants | participants and admin |

Size and MIME limits are set per bucket. See [02 §6.3](02-architecture.md).

Every policy has a test in `supabase/tests/rls/*.test.ts`. These Vitest tests run against the local Supabase stack and use JWTs for anon, owner, other-user and admin, covering the allowed and the denied case.

---

## 5. Indexes (initial)

| Table | Index | Used by |
|---|---|---|
| services | `(status, category_id, published_at desc)`, `(status, subcategory_id, min_price_pesewas)`, GIN `search`, GIN trigram on `title`, `(freelancer_id, status)` | Browse, search, "my services" |
| freelancer_profiles | `(published, ranking_score desc)`, GIN `category_ids`, GIN `search`, GIN `skills`, GIN trigram `handle` | Talent browse and search |
| jobs | `(status, visibility, category_id, published_at desc)`, GIN `search`, `(client_id, created_at desc)` | Job feed, "my jobs" |
| proposals | `(job_id, status, created_at desc)`, `(freelancer_id, created_at desc)` | Proposal lists |
| contracts | `(client_id, updated_at desc)`, `(freelancer_id, updated_at desc)` | Dashboards |
| milestones | `(contract_id, seq)`, `(state)` | Workroom, admin |
| scheduled_tasks | `(status, run_at)` partial index where `status='pending'` | Sweeper |
| payouts | `(user_id, created_at desc)`, `(status, created_at)` | Wallet, admin |
| payments | `(contract_id, created_at desc)`, unique `reference` | Workroom, webhooks |
| conversations | `(user_a, updated_at desc)`, `(user_b, updated_at desc)` | Inbox |
| messages | `(conversation_id, created_at desc)` | Chat |
| notifications | `(user_id, created_at desc)` partial where `read_at is null` | Bell |
| reviews | `(reviewee_id, status, published_at desc)` | Profile reviews |
| disputes | `(state, target_decision_at)` | Admin queue |
| reports | `(status, created_at)` | Admin queue |
| freelancer_profiles | `(application_status, ((application->>'submitted_at')))` | Applications queue |
| concierge_requests | `(status, created_at)` | Concierge queue |

---

## 6. Enumerations (Postgres enums mirrored in `packages/shared/src/enums.ts`)

| Enum | Values |
|---|---|
| user_mode | client, freelancer |
| user_status | active, suspended, deleted |
| entity_type | individual, sole_proprietor, company, ngo, government |
| ghana_region | greater-accra, ashanti, western, western-north, central, eastern, volta, oti, northern, savannah, north-east, upper-east, upper-west, bono, bono-east, ahafo |
| language code (text, validated in Zod) | en, tw (Twi), fat (Fante), gaa (Ga), ee (Ewe), dag (Dagbani), ha (Hausa), nzi (Nzema), fr, other |
| application_status | draft, submitted, approved, changes_requested, rejected |
| application reason (text) | photo_not_clear, profile_incomplete, portfolio_weak, contact_details_in_profile, id_not_verified, category_mismatch, duplicate_account, other |
| kyc_status | none, initiated, pending, verified, failed, manual_review, expired |
| kyc_provider | smileid, mock |
| badge_type | verified_id, icag_member, icag_practising, acca, cima, citg, cimg |
| credential_body / credential_status | ICAG, ACCA, CIMA, CITG, CIMG / submitted, verified, rejected, expired |
| payout_method_type | mobile_money, bank |
| service_status | draft, pending_review, published, changes_requested, paused, archived |
| service_billing | one_off, monthly |
| job_status | draft, pending_review, open, closed, filled, cancelled, rejected |
| contract_type | milestones, monthly |
| budget_kind | fixed, range, monthly |
| experience_level | entry, intermediate, expert |
| job_visibility | public, invite_only |
| location_mode | remote, onsite_possible |
| proposal_status | submitted, shortlisted, declined, withdrawn, hired, closed |
| decline_reason | budget, experience, timing, hired_other, other |
| concierge_status | new, shortlisting, sent, hired, closed |
| offer_status | sent, accepted, declined, withdrawn, expired |
| contract_source | service, proposal, custom_offer, concierge |
| contract_state | awaiting_requirements, active, paused, in_dispute, completed, cancelled, ended |
| milestone_kind | milestone, cycle |
| milestone_state | scheduled, awaiting_funding, funding_pending, funded, submitted, revision_requested, approved, released, in_dispute, refunded, partially_refunded, cancelled |
| delivery_status | submitted, accepted, revision_requested |
| request_type / request_status | cancel_contract, refund_milestone / open, accepted, declined, escalated, withdrawn, resolved |
| payment_status | initialized, pending, success, failed, abandoned, reversed |
| refund_status | queued, pending, processing, processed, needs_attention, failed |
| payout_status | queued, processing, success, failed, reversed, on_hold |
| payout_trigger | auto, manual, admin_retry |
| ledger_tx_type | fund, release, clear, payout_init, payout_success, payout_fail, refund_init, refund_processed, refund_failed, fee_expense, adjustment |
| notif_type | application_decided, verification_result, proposal_received, proposal_status, offer_received, offer_status, contract_started, requirements_needed, milestone_awaiting_funding, milestone_funded, delivery_submitted, revision_requested, auto_approve_reminder, milestone_released, funds_available, payout_sent, payout_failed, cycle_opened, request_received, request_status, dispute_update, review_received, message_received, concierge_shortlist, account_status |
| task_type | verify_payment, auto_approve, remind_approval, clear_funds, run_payout, verify_payout, open_cycle, remind_funding, publish_reviews, escalate_request, expire_offer, requirements_deadline, dispute_response_deadline, reset_allowances, stale_job_nudge, drain_outbox, refresh_snapshots, prune, kyc_retry_poll, expire_credentials, data_export, account_purge, run_payout_retry_same_ref |
| dispute_state | open, awaiting_response, under_review, decided, closed |
| review_status / review_direction | sealed, published, hidden / client_to_freelancer, freelancer_to_client |
