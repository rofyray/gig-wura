export const user_mode = ["client", "freelancer"] as const;
export type UserMode = (typeof user_mode)[number];
export const user_status = ["active", "suspended", "deleted"] as const;
export type UserStatus = (typeof user_status)[number];
export const entity_type = [
  "individual",
  "sole_proprietor",
  "company",
  "ngo",
  "government",
] as const;
export type EntityType = (typeof entity_type)[number];
export const ghana_region = [
  "greater-accra",
  "ashanti",
  "western",
  "western-north",
  "central",
  "eastern",
  "volta",
  "oti",
  "northern",
  "savannah",
  "north-east",
  "upper-east",
  "upper-west",
  "bono",
  "bono-east",
  "ahafo",
] as const;
export type GhanaRegion = (typeof ghana_region)[number];
export const language_code = [
  "en",
  "tw",
  "fat",
  "gaa",
  "ee",
  "dag",
  "ha",
  "nzi",
  "fr",
  "other",
] as const;
export type LanguageCode = (typeof language_code)[number];
export const application_status = [
  "draft",
  "submitted",
  "approved",
  "changes_requested",
  "rejected",
] as const;
export type ApplicationStatus = (typeof application_status)[number];
export const application_reason = [
  "photo_not_clear",
  "profile_incomplete",
  "portfolio_weak",
  "contact_details_in_profile",
  "id_not_verified",
  "category_mismatch",
  "duplicate_account",
  "other",
] as const;
export type ApplicationReason = (typeof application_reason)[number];
export const kyc_status = [
  "none",
  "initiated",
  "pending",
  "verified",
  "failed",
  "manual_review",
  "expired",
] as const;
export type KycStatus = (typeof kyc_status)[number];
export const kyc_provider = ["smileid", "mock"] as const;
export type KycProvider = (typeof kyc_provider)[number];
export const badge_type = [
  "verified_id",
  "icag_member",
  "icag_practising",
  "acca",
  "cima",
  "citg",
  "cimg",
] as const;
export type BadgeType = (typeof badge_type)[number];
export const credential_body = [
  "ICAG",
  "ACCA",
  "CIMA",
  "CITG",
  "CIMG",
] as const;
export type CredentialBody = (typeof credential_body)[number];
export const credential_status = [
  "submitted",
  "verified",
  "rejected",
  "expired",
] as const;
export type CredentialStatus = (typeof credential_status)[number];
export const payout_method_type = ["mobile_money", "bank"] as const;
export type PayoutMethodType = (typeof payout_method_type)[number];
export const service_status = [
  "draft",
  "pending_review",
  "published",
  "changes_requested",
  "paused",
  "archived",
] as const;
export type ServiceStatus = (typeof service_status)[number];
export const service_billing = ["one_off", "monthly"] as const;
export type ServiceBilling = (typeof service_billing)[number];
export const job_status = [
  "draft",
  "pending_review",
  "open",
  "closed",
  "filled",
  "cancelled",
  "rejected",
] as const;
export type JobStatus = (typeof job_status)[number];
export const contract_type = ["milestones", "monthly"] as const;
export type ContractType = (typeof contract_type)[number];
export const budget_kind = ["fixed", "range", "monthly"] as const;
export type BudgetKind = (typeof budget_kind)[number];
export const experience_level = ["entry", "intermediate", "expert"] as const;
export type ExperienceLevel = (typeof experience_level)[number];
export const job_visibility = ["public", "invite_only"] as const;
export type JobVisibility = (typeof job_visibility)[number];
export const location_mode = ["remote", "onsite_possible"] as const;
export type LocationMode = (typeof location_mode)[number];
export const proposal_status = [
  "submitted",
  "shortlisted",
  "declined",
  "withdrawn",
  "hired",
  "closed",
] as const;
export type ProposalStatus = (typeof proposal_status)[number];
export const decline_reason = [
  "budget",
  "experience",
  "timing",
  "hired_other",
  "other",
] as const;
export type DeclineReason = (typeof decline_reason)[number];
export const concierge_status = [
  "new",
  "shortlisting",
  "sent",
  "hired",
  "closed",
] as const;
export type ConciergeStatus = (typeof concierge_status)[number];
export const offer_status = [
  "sent",
  "accepted",
  "declined",
  "withdrawn",
  "expired",
] as const;
export type OfferStatus = (typeof offer_status)[number];
export const contract_source = [
  "service",
  "proposal",
  "custom_offer",
  "concierge",
] as const;
export type ContractSource = (typeof contract_source)[number];
export const contract_state = [
  "awaiting_requirements",
  "active",
  "paused",
  "in_dispute",
  "completed",
  "cancelled",
  "ended",
] as const;
export type ContractState = (typeof contract_state)[number];
export const milestone_kind = ["milestone", "cycle"] as const;
export type MilestoneKind = (typeof milestone_kind)[number];
export const milestone_state = [
  "scheduled",
  "awaiting_funding",
  "funding_pending",
  "funded",
  "submitted",
  "revision_requested",
  "approved",
  "released",
  "in_dispute",
  "refunded",
  "partially_refunded",
  "cancelled",
] as const;
export type MilestoneState = (typeof milestone_state)[number];
export const delivery_status = [
  "submitted",
  "accepted",
  "revision_requested",
] as const;
export type DeliveryStatus = (typeof delivery_status)[number];
export const request_type = ["cancel_contract", "refund_milestone"] as const;
export type RequestType = (typeof request_type)[number];
export const request_status = [
  "open",
  "accepted",
  "declined",
  "escalated",
  "withdrawn",
  "resolved",
] as const;
export type RequestStatus = (typeof request_status)[number];
export const payment_status = [
  "initialized",
  "pending",
  "success",
  "failed",
  "abandoned",
  "reversed",
] as const;
export type PaymentStatus = (typeof payment_status)[number];
export const refund_status = [
  "queued",
  "pending",
  "processing",
  "processed",
  "needs_attention",
  "failed",
] as const;
export type RefundStatus = (typeof refund_status)[number];
export const payout_status = [
  "queued",
  "processing",
  "success",
  "failed",
  "reversed",
  "on_hold",
] as const;
export type PayoutStatus = (typeof payout_status)[number];
export const payout_trigger = ["auto", "manual", "admin_retry"] as const;
export type PayoutTrigger = (typeof payout_trigger)[number];
export const ledger_tx_type = [
  "fund",
  "release",
  "clear",
  "payout_init",
  "payout_success",
  "payout_fail",
  "refund_init",
  "refund_processed",
  "refund_failed",
  "fee_expense",
  "adjustment",
] as const;
export type LedgerTxType = (typeof ledger_tx_type)[number];
export const notif_type = [
  "contract_completed",
  "contract_ended",
  "retainer_paused",
  "retainer_resumed",
  "retainer_cancelled",
  "application_decided",
  "verification_result",
  "proposal_received",
  "proposal_status",
  "job_invited",
  "job_stale_nudge",
  "job_status",
  "offer_received",
  "offer_status",
  "contract_started",
  "requirements_needed",
  "milestone_awaiting_funding",
  "milestone_funded",
  "delivery_submitted",
  "revision_requested",
  "auto_approve_reminder",
  "milestone_released",
  "funds_available",
  "payout_sent",
  "payout_failed",
  "cycle_opened",
  "request_received",
  "request_status",
  "dispute_update",
  "review_received",
  "review_prompt",
  "message_received",
  "concierge_shortlist",
  "account_status",
  "credential_result",
  "credential_expiring",
] as const;
export type NotifType = (typeof notif_type)[number];
export const task_type = [
  "verify_payment",
  "auto_approve",
  "remind_approval",
  "clear_funds",
  "run_payout",
  "verify_payout",
  "open_cycle",
  "remind_funding",
  "publish_reviews",
  "escalate_request",
  "expire_offer",
  "requirements_deadline",
  "dispute_response_deadline",
  "reset_allowances",
  "stale_job_nudge",
  "drain_outbox",
  "refresh_snapshots",
  "prune",
  "kyc_retry_poll",
  "expire_credentials",
  "data_export",
  "account_purge",
  "run_payout_retry_same_ref",
  "noop",
  "run_refund",
] as const;
export type TaskType = (typeof task_type)[number];
export const dispute_state = [
  "open",
  "awaiting_response",
  "under_review",
  "decided",
  "closed",
] as const;
export type DisputeState = (typeof dispute_state)[number];
export const review_status = ["sealed", "published", "hidden"] as const;
export type ReviewStatus = (typeof review_status)[number];
export const review_direction = [
  "client_to_freelancer",
  "freelancer_to_client",
] as const;
export type ReviewDirection = (typeof review_direction)[number];
export const approval_actor = ["client", "auto", "admin"] as const;
export type ApprovalActor = (typeof approval_actor)[number];
export const party_role = ["client", "freelancer"] as const;
export type PartyRole = (typeof party_role)[number];
export const actor_role = ["client", "freelancer", "admin", "system"] as const;
export type ActorRole = (typeof actor_role)[number];
export const payment_kind = ["milestone_funding"] as const;
export type PaymentKind = (typeof payment_kind)[number];
export const clearing_status = ["clearing", "available"] as const;
export type ClearingStatus = (typeof clearing_status)[number];
export const account_kind = [
  "asset",
  "liability",
  "revenue",
  "expense",
] as const;
export type AccountKind = (typeof account_kind)[number];
export const receipt_kind = ["payment", "payout", "refund"] as const;
export type ReceiptKind = (typeof receipt_kind)[number];
export const conversation_kind = ["pair", "contract"] as const;
export type ConversationKind = (typeof conversation_kind)[number];
export const outbox_channel = ["email", "sms"] as const;
export type OutboxChannel = (typeof outbox_channel)[number];
export const outbox_status = [
  "pending",
  "sending",
  "sent",
  "failed",
  "skipped",
] as const;
export type OutboxStatus = (typeof outbox_status)[number];
export const task_status = [
  "pending",
  "running",
  "done",
  "failed",
  "cancelled",
] as const;
export type TaskStatus = (typeof task_status)[number];
export const report_target = [
  "user",
  "service",
  "job",
  "message",
  "review",
] as const;
export type ReportTarget = (typeof report_target)[number];
export const report_status = ["open", "actioned", "dismissed"] as const;
export type ReportStatus = (typeof report_status)[number];
export const safety_event_type = [
  "contact_info_masked",
  "rate_limited",
  "duplicate_id",
  "duplicate_payout_method",
  "suspicious_login",
  "webhook_signature_failed",
  "payment_anomaly",
  "kyc_spoof_detected",
  "provider_unavailable",
] as const;
export type SafetyEventType = (typeof safety_event_type)[number];
export const activity_type = [
  "contract_created",
  "requirements_submitted",
  "contract_completed",
  "contract_ended",
  "milestone_added",
  "milestone_funding_started",
  "milestone_funded",
  "delivery_submitted",
  "revision_requested",
  "milestone_approved",
  "milestone_auto_approved",
  "milestone_released",
  "refund_requested",
  "refund_accepted",
  "refund_declined",
  "request_escalated",
  "dispute_opened",
  "dispute_decided",
  "cycle_opened",
  "retainer_paused",
  "retainer_resumed",
  "retainer_cancelled",
  "review_submitted",
] as const;
export type ActivityType = (typeof activity_type)[number];
export const template_kind = ["job", "service"] as const;
export type TemplateKind = (typeof template_kind)[number];
