CREATE TYPE "public"."account_kind" AS ENUM('asset', 'liability', 'revenue', 'expense');--> statement-breakpoint
CREATE TYPE "public"."activity_type" AS ENUM('contract_created', 'requirements_submitted', 'contract_completed', 'contract_ended', 'milestone_added', 'milestone_funding_started', 'milestone_funded', 'delivery_submitted', 'revision_requested', 'milestone_approved', 'milestone_auto_approved', 'milestone_released', 'refund_requested', 'refund_accepted', 'refund_declined', 'request_escalated', 'dispute_opened', 'dispute_decided', 'cycle_opened', 'retainer_paused', 'retainer_resumed', 'retainer_cancelled', 'review_submitted');--> statement-breakpoint
CREATE TYPE "public"."actor_role" AS ENUM('client', 'freelancer', 'admin', 'system');--> statement-breakpoint
CREATE TYPE "public"."application_status" AS ENUM('draft', 'submitted', 'approved', 'changes_requested', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."approval_actor" AS ENUM('client', 'auto', 'admin');--> statement-breakpoint
CREATE TYPE "public"."badge_type" AS ENUM('verified_id', 'icag_member', 'icag_practising', 'acca', 'cima', 'citg', 'cimg');--> statement-breakpoint
CREATE TYPE "public"."budget_kind" AS ENUM('fixed', 'range', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."clearing_status" AS ENUM('clearing', 'available');--> statement-breakpoint
CREATE TYPE "public"."concierge_status" AS ENUM('new', 'shortlisting', 'sent', 'hired', 'closed');--> statement-breakpoint
CREATE TYPE "public"."contract_source" AS ENUM('service', 'proposal', 'custom_offer', 'concierge');--> statement-breakpoint
CREATE TYPE "public"."contract_state" AS ENUM('awaiting_requirements', 'active', 'paused', 'in_dispute', 'completed', 'cancelled', 'ended');--> statement-breakpoint
CREATE TYPE "public"."contract_type" AS ENUM('milestones', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."conversation_kind" AS ENUM('pair', 'contract');--> statement-breakpoint
CREATE TYPE "public"."credential_body" AS ENUM('ICAG', 'ACCA', 'CIMA', 'CITG', 'CIMG');--> statement-breakpoint
CREATE TYPE "public"."credential_status" AS ENUM('submitted', 'verified', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."decline_reason" AS ENUM('budget', 'experience', 'timing', 'hired_other', 'other');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('submitted', 'accepted', 'revision_requested');--> statement-breakpoint
CREATE TYPE "public"."dispute_state" AS ENUM('open', 'awaiting_response', 'under_review', 'decided', 'closed');--> statement-breakpoint
CREATE TYPE "public"."entity_type" AS ENUM('individual', 'sole_proprietor', 'company', 'ngo', 'government');--> statement-breakpoint
CREATE TYPE "public"."experience_level" AS ENUM('entry', 'intermediate', 'expert');--> statement-breakpoint
CREATE TYPE "public"."ghana_region" AS ENUM('greater-accra', 'ashanti', 'western', 'western-north', 'central', 'eastern', 'volta', 'oti', 'northern', 'savannah', 'north-east', 'upper-east', 'upper-west', 'bono', 'bono-east', 'ahafo');--> statement-breakpoint
CREATE TYPE "public"."job_status" AS ENUM('draft', 'pending_review', 'open', 'closed', 'filled', 'cancelled', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."job_visibility" AS ENUM('public', 'invite_only');--> statement-breakpoint
CREATE TYPE "public"."kyc_provider" AS ENUM('smileid', 'mock');--> statement-breakpoint
CREATE TYPE "public"."kyc_status" AS ENUM('none', 'initiated', 'pending', 'verified', 'failed', 'manual_review', 'expired');--> statement-breakpoint
CREATE TYPE "public"."ledger_tx_type" AS ENUM('fund', 'release', 'clear', 'payout_init', 'payout_success', 'payout_fail', 'refund_init', 'refund_processed', 'refund_failed', 'fee_expense', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."location_mode" AS ENUM('remote', 'onsite_possible');--> statement-breakpoint
CREATE TYPE "public"."milestone_kind" AS ENUM('milestone', 'cycle');--> statement-breakpoint
CREATE TYPE "public"."milestone_state" AS ENUM('scheduled', 'awaiting_funding', 'funding_pending', 'funded', 'submitted', 'revision_requested', 'approved', 'released', 'in_dispute', 'refunded', 'partially_refunded', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."notif_type" AS ENUM('application_decided', 'verification_result', 'proposal_received', 'proposal_status', 'offer_received', 'offer_status', 'contract_started', 'requirements_needed', 'milestone_awaiting_funding', 'milestone_funded', 'delivery_submitted', 'revision_requested', 'auto_approve_reminder', 'milestone_released', 'funds_available', 'payout_sent', 'payout_failed', 'cycle_opened', 'request_received', 'request_status', 'dispute_update', 'review_received', 'message_received', 'concierge_shortlist', 'account_status');--> statement-breakpoint
CREATE TYPE "public"."offer_status" AS ENUM('sent', 'accepted', 'declined', 'withdrawn', 'expired');--> statement-breakpoint
CREATE TYPE "public"."outbox_channel" AS ENUM('email', 'sms');--> statement-breakpoint
CREATE TYPE "public"."outbox_status" AS ENUM('pending', 'sending', 'sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."party_role" AS ENUM('client', 'freelancer');--> statement-breakpoint
CREATE TYPE "public"."payment_kind" AS ENUM('milestone_funding');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('initialized', 'pending', 'success', 'failed', 'abandoned', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."payout_method_type" AS ENUM('mobile_money', 'bank');--> statement-breakpoint
CREATE TYPE "public"."payout_status" AS ENUM('queued', 'processing', 'success', 'failed', 'reversed', 'on_hold');--> statement-breakpoint
CREATE TYPE "public"."payout_trigger" AS ENUM('auto', 'manual', 'admin_retry');--> statement-breakpoint
CREATE TYPE "public"."proposal_status" AS ENUM('submitted', 'shortlisted', 'declined', 'withdrawn', 'hired', 'closed');--> statement-breakpoint
CREATE TYPE "public"."receipt_kind" AS ENUM('payment', 'payout', 'refund');--> statement-breakpoint
CREATE TYPE "public"."refund_status" AS ENUM('queued', 'pending', 'processing', 'processed', 'needs_attention', 'failed');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."report_target" AS ENUM('user', 'service', 'job', 'message', 'review');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('open', 'accepted', 'declined', 'escalated', 'withdrawn', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."request_type" AS ENUM('cancel_contract', 'refund_milestone');--> statement-breakpoint
CREATE TYPE "public"."review_direction" AS ENUM('client_to_freelancer', 'freelancer_to_client');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('sealed', 'published', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."safety_event_type" AS ENUM('contact_info_masked', 'rate_limited', 'duplicate_id', 'duplicate_payout_method', 'suspicious_login', 'webhook_signature_failed');--> statement-breakpoint
CREATE TYPE "public"."service_billing" AS ENUM('one_off', 'monthly');--> statement-breakpoint
CREATE TYPE "public"."service_status" AS ENUM('draft', 'pending_review', 'published', 'changes_requested', 'paused', 'archived');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('pending', 'running', 'done', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."task_type" AS ENUM('verify_payment', 'auto_approve', 'remind_approval', 'clear_funds', 'run_payout', 'verify_payout', 'open_cycle', 'remind_funding', 'publish_reviews', 'escalate_request', 'expire_offer', 'requirements_deadline', 'dispute_response_deadline', 'reset_allowances', 'stale_job_nudge', 'drain_outbox', 'refresh_snapshots', 'prune', 'kyc_retry_poll', 'expire_credentials', 'data_export', 'account_purge', 'run_payout_retry_same_ref', 'noop');--> statement-breakpoint
CREATE TYPE "public"."template_kind" AS ENUM('job', 'service');--> statement-breakpoint
CREATE TYPE "public"."user_mode" AS ENUM('client', 'freelancer');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'suspended', 'deleted');--> statement-breakpoint
CREATE TABLE "admin_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_table" text NOT NULL,
	"target_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"scopes" text[] DEFAULT '{}' NOT NULL,
	"action" text NOT NULL,
	"target_table" text NOT NULL,
	"target_id" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "blocks" (
	"blocker_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "blocks_check_0" CHECK (blocker_id <> blocked_id)
);
--> statement-breakpoint
ALTER TABLE "blocks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name_key" text NOT NULL,
	"description_key" text NOT NULL,
	"icon" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "clearing_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"contract_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"amount_pesewas" bigint NOT NULL,
	"available_at" timestamp with time zone NOT NULL,
	"status" "clearing_status" DEFAULT 'clearing' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clearing_items_amount_pesewas_nonnegative" CHECK ("clearing_items"."amount_pesewas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "clearing_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "client_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"name" text,
	"business_name" text,
	"entity_type" "entity_type" NOT NULL,
	"industry" text,
	"team_size" text,
	"region" "ghana_region" NOT NULL,
	"city" text,
	"links" jsonb,
	"verified_phone" boolean DEFAULT false NOT NULL,
	"verified_payment" boolean DEFAULT false NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "concierge_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid,
	"contact" jsonb NOT NULL,
	"need" text NOT NULL,
	"category_id" text,
	"budget_hint" text,
	"timeline_hint" text,
	"status" "concierge_status" DEFAULT 'new' NOT NULL,
	"shortlist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assigned_to" uuid,
	"internal_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "concierge_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contract_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"type" "activity_type" NOT NULL,
	"actor_id" uuid,
	"actor_role" "actor_role" NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contract_activity" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contract_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"milestone_id" uuid,
	"type" "request_type" NOT NULL,
	"amount_pesewas" bigint,
	"requested_by" uuid NOT NULL,
	"reason_code" text NOT NULL,
	"note" text,
	"status" "request_status" DEFAULT 'open' NOT NULL,
	"respond_by" timestamp with time zone NOT NULL,
	"response" jsonb,
	"dispute_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_requests_amount_pesewas_nonnegative" CHECK ("contract_requests"."amount_pesewas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "contract_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"source" "contract_source" NOT NULL,
	"service_id" uuid,
	"tier_key" text,
	"job_id" uuid,
	"offer_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"type" "contract_type" NOT NULL,
	"state" "contract_state" DEFAULT 'active' NOT NULL,
	"requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"revisions_per_delivery" integer DEFAULT 0 NOT NULL,
	"platform_fee_bps" integer NOT NULL,
	"processing_fee_bps" integer NOT NULL,
	"config_version" integer NOT NULL,
	"client_entity_type" "entity_type" NOT NULL,
	"value_pesewas" bigint DEFAULT 0 NOT NULL,
	"funded_pesewas" bigint DEFAULT 0 NOT NULL,
	"released_pesewas" bigint DEFAULT 0 NOT NULL,
	"refunded_pesewas" bigint DEFAULT 0 NOT NULL,
	"monthly" jsonb,
	"current_milestone_id" uuid,
	"ended_by" text,
	"end_reason" text,
	"review_window_closes_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contracts_value_pesewas_nonnegative" CHECK ("contracts"."value_pesewas" >= 0),
	CONSTRAINT "contracts_funded_pesewas_nonnegative" CHECK ("contracts"."funded_pesewas" >= 0),
	CONSTRAINT "contracts_released_pesewas_nonnegative" CHECK ("contracts"."released_pesewas" >= 0),
	CONSTRAINT "contracts_refunded_pesewas_nonnegative" CHECK ("contracts"."refunded_pesewas" >= 0),
	CONSTRAINT "contracts_check_0" CHECK (client_id<>freelancer_id),
	CONSTRAINT "contracts_check_1" CHECK (platform_fee_bps between 0 and 10000),
	CONSTRAINT "contracts_check_2" CHECK (processing_fee_bps between 0 and 10000),
	CONSTRAINT "contracts_check_3" CHECK (revisions_per_delivery>=0)
);
--> statement-breakpoint
ALTER TABLE "contracts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "conversation_kind" NOT NULL,
	"user_a" uuid NOT NULL,
	"user_b" uuid NOT NULL,
	"contract_id" uuid,
	"context" jsonb,
	"has_contract" boolean DEFAULT false NOT NULL,
	"last_message" jsonb,
	"unread" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"blocked_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_contract_id_key" UNIQUE("contract_id"),
	CONSTRAINT "conversations_check_0" CHECK (user_a<user_b),
	CONSTRAINT "conversations_check_1" CHECK ((kind='pair' and contract_id is null) or (kind='contract' and contract_id is not null))
);
--> statement-breakpoint
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"body" "credential_body" NOT NULL,
	"member_number" text NOT NULL,
	"claims_practising_licence" boolean DEFAULT false NOT NULL,
	"evidence_path" text,
	"status" "credential_status" DEFAULT 'submitted' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "credentials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"message" text NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"links" text[],
	"status" "delivery_status" DEFAULT 'submitted' NOT NULL,
	"client_feedback" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deliveries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"request_id" uuid,
	"opened_by" uuid NOT NULL,
	"against_id" uuid NOT NULL,
	"reason_code" text NOT NULL,
	"statement" text NOT NULL,
	"evidence" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"response" jsonb,
	"state" "dispute_state" DEFAULT 'open' NOT NULL,
	"amount_pesewas" bigint NOT NULL,
	"decision" jsonb,
	"assigned_to" uuid,
	"target_decision_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disputes_amount_pesewas_nonnegative" CHECK ("disputes"."amount_pesewas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "disputes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "freelancer_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"handle" "citext" NOT NULL,
	"headline" text,
	"bio" text,
	"region" "ghana_region",
	"city" text,
	"languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"category_ids" text[] DEFAULT '{}' NOT NULL,
	"subcategory_ids" text[],
	"skills" text[],
	"tools" text[],
	"hourly_guide_pesewas" bigint,
	"project_from_pesewas" bigint,
	"monthly_from_pesewas" bigint,
	"availability" jsonb DEFAULT '{"status":"available"}'::jsonb NOT NULL,
	"experience" jsonb DEFAULT '[]'::jsonb,
	"education" jsonb DEFAULT '[]'::jsonb,
	"certifications" jsonb DEFAULT '[]'::jsonb,
	"application_status" "application_status" DEFAULT 'draft' NOT NULL,
	"application" jsonb DEFAULT '{}'::jsonb,
	"kyc_status" "kyc_status" DEFAULT 'none' NOT NULL,
	"kyc_verified_at" timestamp with time zone,
	"badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ranking_score" numeric DEFAULT '0' NOT NULL,
	"search" "tsvector",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "freelancer_profiles_handle_key" UNIQUE("handle"),
	CONSTRAINT "freelancer_profiles_hourly_guide_pesewas_nonnegative" CHECK ("freelancer_profiles"."hourly_guide_pesewas" >= 0),
	CONSTRAINT "freelancer_profiles_project_from_pesewas_nonnegative" CHECK ("freelancer_profiles"."project_from_pesewas" >= 0),
	CONSTRAINT "freelancer_profiles_monthly_from_pesewas_nonnegative" CHECK ("freelancer_profiles"."monthly_from_pesewas" >= 0),
	CONSTRAINT "freelancer_profiles_check_0" CHECK (handle ~ '^[a-z0-9-]{3,30}$'),
	CONSTRAINT "freelancer_profiles_check_1" CHECK (char_length(headline)<=70),
	CONSTRAINT "freelancer_profiles_check_2" CHECK (char_length(bio)<=1200),
	CONSTRAINT "freelancer_profiles_check_3" CHECK (cardinality(skills)<=15),
	CONSTRAINT "freelancer_profiles_check_4" CHECK (cardinality(tools)<=15)
);
--> statement-breakpoint
ALTER TABLE "freelancer_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "job_invites" (
	"job_id" uuid NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"invited_by" uuid NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_invites_job_id_freelancer_id_pk" PRIMARY KEY("job_id","freelancer_id")
);
--> statement-breakpoint
ALTER TABLE "job_invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"status" "job_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category_id" text NOT NULL,
	"subcategory_id" text NOT NULL,
	"skills" text[],
	"contract_type" "contract_type" DEFAULT 'milestones' NOT NULL,
	"budget_kind" "budget_kind" DEFAULT 'fixed' NOT NULL,
	"budget_min_pesewas" bigint,
	"budget_max_pesewas" bigint,
	"start_by" date,
	"duration_days" integer,
	"experience_level" "experience_level",
	"visibility" "job_visibility" DEFAULT 'public' NOT NULL,
	"location_mode" "location_mode" DEFAULT 'remote' NOT NULL,
	"location_region" "ghana_region",
	"language_prefs" text[],
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"template_id" text,
	"proposal_count" integer DEFAULT 0 NOT NULL,
	"proposal_cap" integer DEFAULT 25 NOT NULL,
	"client_snapshot" jsonb,
	"moderation" jsonb,
	"search" "tsvector",
	"published_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"last_client_activity_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_budget_min_pesewas_nonnegative" CHECK ("jobs"."budget_min_pesewas" >= 0),
	CONSTRAINT "jobs_budget_max_pesewas_nonnegative" CHECK ("jobs"."budget_max_pesewas" >= 0),
	CONSTRAINT "jobs_check_0" CHECK (budget_max_pesewas >= budget_min_pesewas),
	CONSTRAINT "jobs_check_1" CHECK (proposal_count>=0),
	CONSTRAINT "jobs_check_2" CHECK (proposal_cap>0)
);
--> statement-breakpoint
ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "kyc_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" "kyc_provider" NOT NULL,
	"provider_job_id" text,
	"status" "kyc_status" DEFAULT 'initiated' NOT NULL,
	"result_code" text,
	"checks" jsonb,
	"verified_name" text,
	"masked_id_number" text,
	"id_number_hash" text,
	"attempt" integer NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kyc_verifications_provider_job_id_key" UNIQUE("provider_job_id"),
	CONSTRAINT "kyc_verifications_check_0" CHECK (attempt > 0)
);
--> statement-breakpoint
ALTER TABLE "kyc_verifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "account_kind" NOT NULL,
	"balance_pesewas" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_accounts_check_0" CHECK (not (id like 'hold:%' or id like 'wallet:%' or id='refunds:payable' or id like 'suspense:%') or balance_pesewas>=0)
);
--> statement-breakpoint
ALTER TABLE "ledger_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_postings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"debit_pesewas" bigint DEFAULT 0 NOT NULL,
	"credit_pesewas" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_postings_debit_pesewas_nonnegative" CHECK ("ledger_postings"."debit_pesewas" >= 0),
	CONSTRAINT "ledger_postings_credit_pesewas_nonnegative" CHECK ("ledger_postings"."credit_pesewas" >= 0),
	CONSTRAINT "ledger_postings_check_0" CHECK ((debit_pesewas=0) <> (credit_pesewas=0))
);
--> statement-breakpoint
ALTER TABLE "ledger_postings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ledger_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idempotency_key" text NOT NULL,
	"type" "ledger_tx_type" NOT NULL,
	"refs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_transactions_idempotency_key_key" UNIQUE("idempotency_key")
);
--> statement-breakpoint
ALTER TABLE "ledger_transactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "message_reads" (
	"conversation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"last_read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "message_reads_conversation_id_user_id_pk" PRIMARY KEY("conversation_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "message_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"sender_id" uuid,
	"body" text,
	"masked" boolean DEFAULT false NOT NULL,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"system" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_check_0" CHECK (char_length(body)<=4000),
	CONSTRAINT "messages_check_1" CHECK (body is not null or system is not null)
);
--> statement-breakpoint
ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"kind" "milestone_kind" NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"amount_pesewas" bigint NOT NULL,
	"state" "milestone_state" DEFAULT 'scheduled' NOT NULL,
	"cycle_start" date,
	"cycle_end" date,
	"due_date" date,
	"payment_id" uuid,
	"funded_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"auto_approve_at" timestamp with time zone,
	"revisions_used" integer DEFAULT 0 NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" "approval_actor",
	"released_at" timestamp with time zone,
	"released_to_freelancer_pesewas" bigint,
	"platform_fee_pesewas" bigint,
	"refunded_pesewas" bigint DEFAULT 0 NOT NULL,
	"checklist" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "milestones_contract_id_seq_key" UNIQUE("contract_id","seq"),
	CONSTRAINT "milestones_amount_pesewas_nonnegative" CHECK ("milestones"."amount_pesewas" >= 0),
	CONSTRAINT "milestones_released_to_freelancer_pesewas_nonnegative" CHECK ("milestones"."released_to_freelancer_pesewas" >= 0),
	CONSTRAINT "milestones_platform_fee_pesewas_nonnegative" CHECK ("milestones"."platform_fee_pesewas" >= 0),
	CONSTRAINT "milestones_refunded_pesewas_nonnegative" CHECK ("milestones"."refunded_pesewas" >= 0),
	CONSTRAINT "milestones_check_0" CHECK (amount_pesewas>0),
	CONSTRAINT "milestones_check_1" CHECK (seq>0),
	CONSTRAINT "milestones_check_2" CHECK (revisions_used>=0),
	CONSTRAINT "milestones_check_3" CHECK (refunded_pesewas<=amount_pesewas)
);
--> statement-breakpoint
ALTER TABLE "milestones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notification_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" "outbox_channel" NOT NULL,
	"template" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "outbox_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"send_after" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notification_outbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notif_type" NOT NULL,
	"title_key" text NOT NULL,
	"body_key" text NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"href" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"created_by" "party_role" NOT NULL,
	"source" "contract_source" NOT NULL,
	"proposal_id" uuid,
	"job_id" uuid,
	"service_id" uuid,
	"concierge_request_id" uuid,
	"terms" jsonb NOT NULL,
	"status" "offer_status" DEFAULT 'sent' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"responded_at" timestamp with time zone,
	"contract_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "offers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "payment_kind" DEFAULT 'milestone_funding' NOT NULL,
	"contract_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"amount_pesewas" bigint NOT NULL,
	"processing_fee_pesewas" bigint NOT NULL,
	"total_pesewas" bigint NOT NULL,
	"reference" text NOT NULL,
	"attempt" integer NOT NULL,
	"status" "payment_status" DEFAULT 'initialized' NOT NULL,
	"channel" text,
	"paystack_transaction_id" text,
	"paid_at" timestamp with time zone,
	"paystack_fees_pesewas" bigint,
	"gateway_response" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_reference_key" UNIQUE("reference"),
	CONSTRAINT "payments_amount_pesewas_nonnegative" CHECK ("payments"."amount_pesewas" >= 0),
	CONSTRAINT "payments_processing_fee_pesewas_nonnegative" CHECK ("payments"."processing_fee_pesewas" >= 0),
	CONSTRAINT "payments_total_pesewas_nonnegative" CHECK ("payments"."total_pesewas" >= 0),
	CONSTRAINT "payments_paystack_fees_pesewas_nonnegative" CHECK ("payments"."paystack_fees_pesewas" >= 0),
	CONSTRAINT "payments_check_0" CHECK (amount_pesewas>0),
	CONSTRAINT "payments_check_1" CHECK (attempt>0),
	CONSTRAINT "payments_check_2" CHECK (total_pesewas=amount_pesewas+processing_fee_pesewas)
);
--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payout_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "payout_method_type" NOT NULL,
	"bank_code" text NOT NULL,
	"account_number_masked" text NOT NULL,
	"account_number_hash" text NOT NULL,
	"account_name" text NOT NULL,
	"recipient_code" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payout_methods_type_account_number_hash_key" UNIQUE("type","account_number_hash")
);
--> statement-breakpoint
ALTER TABLE "payout_methods" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"amount_pesewas" bigint NOT NULL,
	"transfer_fee_pesewas" bigint DEFAULT 0 NOT NULL,
	"payout_method_id" uuid NOT NULL,
	"recipient_code" text NOT NULL,
	"reference" text NOT NULL,
	"trigger" "payout_trigger" NOT NULL,
	"status" "payout_status" DEFAULT 'queued' NOT NULL,
	"hold_reason" text,
	"paystack_transfer_code" text,
	"failure_reason" text,
	"attempt" integer DEFAULT 1 NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_reference_key" UNIQUE("reference"),
	CONSTRAINT "payouts_amount_pesewas_nonnegative" CHECK ("payouts"."amount_pesewas" >= 0),
	CONSTRAINT "payouts_transfer_fee_pesewas_nonnegative" CHECK ("payouts"."transfer_fee_pesewas" >= 0),
	CONSTRAINT "payouts_check_0" CHECK (amount_pesewas>0),
	CONSTRAINT "payouts_check_1" CHECK (attempt>0)
);
--> statement-breakpoint
ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform_config" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"platform_fee_bps" integer DEFAULT 1000 NOT NULL,
	"processing_fee_bps" integer DEFAULT 195 NOT NULL,
	"timers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"limits" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"flags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_config_check_0" CHECK (id=1),
	CONSTRAINT "platform_config_check_1" CHECK (version>0),
	CONSTRAINT "platform_config_check_2" CHECK (platform_fee_bps between 0 and 10000),
	CONSTRAINT "platform_config_check_3" CHECK (processing_fee_bps between 0 and 10000)
);
--> statement-breakpoint
ALTER TABLE "platform_config" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "platform_config_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_config_history_version_key" UNIQUE("version")
);
--> statement-breakpoint
ALTER TABLE "platform_config_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "portfolio_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"category_id" text,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"link" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "portfolio_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "proposal_allowances" (
	"user_id" uuid NOT NULL,
	"period" text NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"limit" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_allowances_user_id_period_pk" PRIMARY KEY("user_id","period"),
	CONSTRAINT "proposal_allowances_check_0" CHECK (used >= 0),
	CONSTRAINT "proposal_allowances_check_1" CHECK ("limit" >= 0),
	CONSTRAINT "proposal_allowances_check_2" CHECK (used <= "limit")
);
--> statement-breakpoint
ALTER TABLE "proposal_allowances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"status" "proposal_status" DEFAULT 'submitted' NOT NULL,
	"cover_letter" text NOT NULL,
	"pricing" jsonb NOT NULL,
	"timeline_days" integer,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fee_preview" jsonb NOT NULL,
	"decline_reason" "decline_reason",
	"freelancer_snapshot" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_job_id_freelancer_id_key" UNIQUE("job_id","freelancer_id"),
	CONSTRAINT "proposals_check_0" CHECK (char_length(cover_letter) between 50 and 2000)
);
--> statement-breakpoint
ALTER TABLE "proposals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"tokens" numeric NOT NULL,
	"refilled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text NOT NULL,
	"kind" "receipt_kind" NOT NULL,
	"user_id" uuid NOT NULL,
	"counterparty_name" text NOT NULL,
	"lines" jsonb NOT NULL,
	"total_pesewas" bigint NOT NULL,
	"contract_id" uuid,
	"payment_id" uuid,
	"payout_id" uuid,
	"refund_id" uuid,
	"client_entity_type" "entity_type",
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receipts_number_key" UNIQUE("number"),
	CONSTRAINT "receipts_total_pesewas_nonnegative" CHECK ("receipts"."total_pesewas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "receipts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payment_id" uuid NOT NULL,
	"milestone_id" uuid NOT NULL,
	"amount_pesewas" bigint NOT NULL,
	"reason" text NOT NULL,
	"paystack_refund_id" text,
	"status" "refund_status" DEFAULT 'queued' NOT NULL,
	"requested_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "refunds_amount_pesewas_nonnegative" CHECK ("refunds"."amount_pesewas" >= 0)
);
--> statement-breakpoint
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" uuid NOT NULL,
	"target_type" "report_target" NOT NULL,
	"target_id" uuid NOT NULL,
	"reason_code" text NOT NULL,
	"details" text,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"action" text,
	"handled_by" uuid,
	"handled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contract_id" uuid NOT NULL,
	"reviewer_id" uuid NOT NULL,
	"reviewee_id" uuid NOT NULL,
	"direction" "review_direction" NOT NULL,
	"ratings" jsonb NOT NULL,
	"overall" numeric NOT NULL,
	"text" text NOT NULL,
	"status" "review_status" DEFAULT 'sealed' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"reply" jsonb,
	"hidden_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reviews_contract_id_reviewer_id_key" UNIQUE("contract_id","reviewer_id"),
	CONSTRAINT "reviews_check_0" CHECK (char_length(text) between 10 and 1000),
	CONSTRAINT "reviews_check_1" CHECK (overall between 1 and 5),
	CONSTRAINT "reviews_check_2" CHECK (reviewer_id<>reviewee_id)
);
--> statement-breakpoint
ALTER TABLE "reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "safety_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "safety_event_type" NOT NULL,
	"user_id" uuid,
	"refs" jsonb,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "safety_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "scheduled_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" "task_type" NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"ref_table" text NOT NULL,
	"ref_id" uuid NOT NULL,
	"dedupe_key" text NOT NULL,
	"status" "task_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"locked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scheduled_tasks_dedupe_key_key" UNIQUE("dedupe_key"),
	CONSTRAINT "scheduled_tasks_check_0" CHECK (attempts>=0)
);
--> statement-breakpoint
ALTER TABLE "scheduled_tasks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"freelancer_id" uuid NOT NULL,
	"status" "service_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"slug" "citext",
	"category_id" text NOT NULL,
	"subcategory_id" text NOT NULL,
	"description" text,
	"gallery" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"billing" "service_billing" DEFAULT 'one_off' NOT NULL,
	"tiers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requirements" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"moderation" jsonb,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"freelancer_snapshot" jsonb,
	"min_price_pesewas" bigint,
	"search" "tsvector",
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_slug_key" UNIQUE("slug"),
	CONSTRAINT "services_min_price_pesewas_nonnegative" CHECK ("services"."min_price_pesewas" >= 0),
	CONSTRAINT "services_check_0" CHECK (char_length(title) between 15 and 80),
	CONSTRAINT "services_check_1" CHECK (char_length(description)<=1500),
	CONSTRAINT "services_check_2" CHECK (cardinality(tags)<=5),
	CONSTRAINT "services_check_3" CHECK (jsonb_typeof(gallery)='array' and jsonb_array_length(gallery)<=4),
	CONSTRAINT "services_check_4" CHECK (jsonb_typeof(tiers)='array' and jsonb_array_length(tiers) between 1 and 3),
	CONSTRAINT "services_check_5" CHECK (jsonb_typeof(requirements)='array' and jsonb_array_length(requirements)<=10)
);
--> statement-breakpoint
ALTER TABLE "services" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sms_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"to_hash" text NOT NULL,
	"template" text NOT NULL,
	"provider" text NOT NULL,
	"status" text NOT NULL,
	"cost_estimate" numeric,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sms_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "step_up_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "step_up_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "subcategories" (
	"id" text PRIMARY KEY NOT NULL,
	"category_id" text NOT NULL,
	"slug" text NOT NULL,
	"name_key" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"restricted_to" "badge_type",
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "subcategories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "templates" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "template_kind" NOT NULL,
	"subcategory_id" text NOT NULL,
	"title_key" text NOT NULL,
	"body" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "templates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"avatar_path" text,
	"email" text,
	"phone_e164" text,
	"phone_verified_at" timestamp with time zone,
	"is_client" boolean DEFAULT false NOT NULL,
	"is_freelancer" boolean DEFAULT false NOT NULL,
	"active_mode" "user_mode" DEFAULT 'client' NOT NULL,
	"status" "user_status" DEFAULT 'active' NOT NULL,
	"suspension" jsonb,
	"locale" text DEFAULT 'en-GH' NOT NULL,
	"notification_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"onboarding" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_e164_key" UNIQUE("phone_e164")
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"event" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"status" text DEFAULT 'received' NOT NULL,
	"payload_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "webhook_events_dedupe_key_key" UNIQUE("dedupe_key")
);
--> statement-breakpoint
ALTER TABLE "webhook_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_notes" ADD CONSTRAINT "admin_notes_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clearing_items" ADD CONSTRAINT "clearing_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clearing_items" ADD CONSTRAINT "clearing_items_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clearing_items" ADD CONSTRAINT "clearing_items_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_requests" ADD CONSTRAINT "concierge_requests_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_requests" ADD CONSTRAINT "concierge_requests_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concierge_requests" ADD CONSTRAINT "concierge_requests_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_activity" ADD CONSTRAINT "contract_activity_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_activity" ADD CONSTRAINT "contract_activity_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_requests" ADD CONSTRAINT "contract_requests_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_requests" ADD CONSTRAINT "contract_requests_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_requests" ADD CONSTRAINT "contract_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_requests" ADD CONSTRAINT "contract_requests_dispute_id_disputes_id_fk" FOREIGN KEY ("dispute_id") REFERENCES "public"."disputes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_current_milestone_id_milestones_id_fk" FOREIGN KEY ("current_milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_a_users_id_fk" FOREIGN KEY ("user_a") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_b_users_id_fk" FOREIGN KEY ("user_b") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credentials" ADD CONSTRAINT "credentials_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_request_id_contract_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."contract_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_against_id_users_id_fk" FOREIGN KEY ("against_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freelancer_profiles" ADD CONSTRAINT "freelancer_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_invites" ADD CONSTRAINT "job_invites_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_invites" ADD CONSTRAINT "job_invites_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_invites" ADD CONSTRAINT "job_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_subcategory_id_subcategories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_template_id_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."templates"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kyc_verifications" ADD CONSTRAINT "kyc_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_postings" ADD CONSTRAINT "ledger_postings_transaction_id_ledger_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."ledger_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_postings" ADD CONSTRAINT "ledger_postings_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_reads" ADD CONSTRAINT "message_reads_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message_reads" ADD CONSTRAINT "message_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_concierge_request_id_concierge_requests_id_fk" FOREIGN KEY ("concierge_request_id") REFERENCES "public"."concierge_requests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payout_methods" ADD CONSTRAINT "payout_methods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_method_id_payout_methods_id_fk" FOREIGN KEY ("payout_method_id") REFERENCES "public"."payout_methods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_config" ADD CONSTRAINT "platform_config_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_config_history" ADD CONSTRAINT "platform_config_history_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_items" ADD CONSTRAINT "portfolio_items_user_id_freelancer_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."freelancer_profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_items" ADD CONSTRAINT "portfolio_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_allowances" ADD CONSTRAINT "proposal_allowances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_client_id_users_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_payout_id_payouts_id_fk" FOREIGN KEY ("payout_id") REFERENCES "public"."payouts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_refund_id_refunds_id_fk" FOREIGN KEY ("refund_id") REFERENCES "public"."refunds"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_milestone_id_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "public"."contracts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_reviewee_id_users_id_fk" FOREIGN KEY ("reviewee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "safety_events" ADD CONSTRAINT "safety_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_freelancer_id_users_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_subcategory_id_subcategories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_up_tokens" ADD CONSTRAINT "step_up_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategories" ADD CONSTRAINT "subcategories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_subcategory_id_subcategories_id_fk" FOREIGN KEY ("subcategory_id") REFERENCES "public"."subcategories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_id_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concierge_requests_status_created_at_idx" ON "concierge_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "contracts_client_id_updated_at_idx" ON "contracts" USING btree ("client_id","updated_at");--> statement-breakpoint
CREATE INDEX "contracts_freelancer_id_updated_at_idx" ON "contracts" USING btree ("freelancer_id","updated_at");--> statement-breakpoint
CREATE INDEX "conversations_user_a_updated_at_idx" ON "conversations" USING btree ("user_a","updated_at");--> statement-breakpoint
CREATE INDEX "conversations_user_b_updated_at_idx" ON "conversations" USING btree ("user_b","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "conversations_pair_unique" ON "conversations" USING btree ("kind","user_a","user_b") WHERE kind='pair';--> statement-breakpoint
CREATE INDEX "disputes_state_target_decision_at_idx" ON "disputes" USING btree ("state","target_decision_at");--> statement-breakpoint
CREATE INDEX "freelancer_profiles_published_ranking_score_idx" ON "freelancer_profiles" USING btree ("published","ranking_score");--> statement-breakpoint
CREATE INDEX "freelancer_profiles_application_status_idx" ON "freelancer_profiles" USING btree ("application_status");--> statement-breakpoint
CREATE INDEX "freelancer_profiles_search_idx" ON "freelancer_profiles" USING gin ("search");--> statement-breakpoint
CREATE INDEX "jobs_status_visibility_category_id_published_at_idx" ON "jobs" USING btree ("status","visibility","category_id","published_at");--> statement-breakpoint
CREATE INDEX "jobs_client_id_created_at_idx" ON "jobs" USING btree ("client_id","created_at");--> statement-breakpoint
CREATE INDEX "jobs_search_idx" ON "jobs" USING gin ("search");--> statement-breakpoint
CREATE UNIQUE INDEX "kyc_verified_id_unique" ON "kyc_verifications" USING btree ("id_number_hash") WHERE status='verified';--> statement-breakpoint
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "milestones_state_idx" ON "milestones" USING btree ("state");--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications" USING btree ("user_id","created_at") WHERE read_at is null;--> statement-breakpoint
CREATE INDEX "payments_contract_id_created_at_idx" ON "payments" USING btree ("contract_id","created_at");--> statement-breakpoint
CREATE INDEX "payouts_user_id_created_at_idx" ON "payouts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "payouts_status_created_at_idx" ON "payouts" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "proposals_job_id_status_created_at_idx" ON "proposals" USING btree ("job_id","status","created_at");--> statement-breakpoint
CREATE INDEX "proposals_freelancer_id_created_at_idx" ON "proposals" USING btree ("freelancer_id","created_at");--> statement-breakpoint
CREATE INDEX "reports_status_created_at_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reviews_reviewee_id_status_published_at_idx" ON "reviews" USING btree ("reviewee_id","status","published_at");--> statement-breakpoint
CREATE INDEX "scheduled_tasks_due_idx" ON "scheduled_tasks" USING btree ("status","run_at") WHERE status='pending';--> statement-breakpoint
CREATE INDEX "services_status_category_id_published_at_idx" ON "services" USING btree ("status","category_id","published_at");--> statement-breakpoint
CREATE INDEX "services_status_subcategory_id_min_price_pesewas_idx" ON "services" USING btree ("status","subcategory_id","min_price_pesewas");--> statement-breakpoint
CREATE INDEX "services_freelancer_id_status_idx" ON "services" USING btree ("freelancer_id","status");--> statement-breakpoint
CREATE INDEX "services_search_idx" ON "services" USING gin ("search");