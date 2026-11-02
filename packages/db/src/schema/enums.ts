import { pgEnum } from "drizzle-orm/pg-core";
import * as shared from "@gigwura/shared/enums";
export const userMode = pgEnum("user_mode", shared.user_mode);
export const userStatus = pgEnum("user_status", shared.user_status);
export const entityType = pgEnum("entity_type", shared.entity_type);
export const ghanaRegion = pgEnum("ghana_region", shared.ghana_region);
export const applicationStatus = pgEnum(
  "application_status",
  shared.application_status,
);
export const kycStatus = pgEnum("kyc_status", shared.kyc_status);
export const kycProvider = pgEnum("kyc_provider", shared.kyc_provider);
export const badgeType = pgEnum("badge_type", shared.badge_type);
export const credentialBody = pgEnum("credential_body", shared.credential_body);
export const credentialStatus = pgEnum(
  "credential_status",
  shared.credential_status,
);
export const payoutMethodType = pgEnum(
  "payout_method_type",
  shared.payout_method_type,
);
export const serviceStatus = pgEnum("service_status", shared.service_status);
export const serviceBilling = pgEnum("service_billing", shared.service_billing);
export const jobStatus = pgEnum("job_status", shared.job_status);
export const contractType = pgEnum("contract_type", shared.contract_type);
export const budgetKind = pgEnum("budget_kind", shared.budget_kind);
export const experienceLevel = pgEnum(
  "experience_level",
  shared.experience_level,
);
export const jobVisibility = pgEnum("job_visibility", shared.job_visibility);
export const locationMode = pgEnum("location_mode", shared.location_mode);
export const proposalStatus = pgEnum("proposal_status", shared.proposal_status);
export const declineReason = pgEnum("decline_reason", shared.decline_reason);
export const conciergeStatus = pgEnum(
  "concierge_status",
  shared.concierge_status,
);
export const offerStatus = pgEnum("offer_status", shared.offer_status);
export const contractSource = pgEnum("contract_source", shared.contract_source);
export const contractState = pgEnum("contract_state", shared.contract_state);
export const milestoneKind = pgEnum("milestone_kind", shared.milestone_kind);
export const milestoneState = pgEnum("milestone_state", shared.milestone_state);
export const deliveryStatus = pgEnum("delivery_status", shared.delivery_status);
export const requestType = pgEnum("request_type", shared.request_type);
export const requestStatus = pgEnum("request_status", shared.request_status);
export const paymentStatus = pgEnum("payment_status", shared.payment_status);
export const refundStatus = pgEnum("refund_status", shared.refund_status);
export const payoutStatus = pgEnum("payout_status", shared.payout_status);
export const payoutTrigger = pgEnum("payout_trigger", shared.payout_trigger);
export const ledgerTxType = pgEnum("ledger_tx_type", shared.ledger_tx_type);
export const notifType = pgEnum("notif_type", shared.notif_type);
export const taskType = pgEnum("task_type", shared.task_type);
export const disputeState = pgEnum("dispute_state", shared.dispute_state);
export const reviewStatus = pgEnum("review_status", shared.review_status);
export const reviewDirection = pgEnum(
  "review_direction",
  shared.review_direction,
);
export const approvalActor = pgEnum("approval_actor", shared.approval_actor);
export const partyRole = pgEnum("party_role", shared.party_role);
export const actorRole = pgEnum("actor_role", shared.actor_role);
export const paymentKind = pgEnum("payment_kind", shared.payment_kind);
export const clearingStatus = pgEnum("clearing_status", shared.clearing_status);
export const accountKind = pgEnum("account_kind", shared.account_kind);
export const receiptKind = pgEnum("receipt_kind", shared.receipt_kind);
export const conversationKind = pgEnum(
  "conversation_kind",
  shared.conversation_kind,
);
export const outboxChannel = pgEnum("outbox_channel", shared.outbox_channel);
export const outboxStatus = pgEnum("outbox_status", shared.outbox_status);
export const taskStatus = pgEnum("task_status", shared.task_status);
export const reportTarget = pgEnum("report_target", shared.report_target);
export const reportStatus = pgEnum("report_status", shared.report_status);
export const safetyEventType = pgEnum(
  "safety_event_type",
  shared.safety_event_type,
);
export const activityType = pgEnum("activity_type", shared.activity_type);
export const templateKind = pgEnum("template_kind", shared.template_kind);
