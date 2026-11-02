import "server-only";
import {
  notif_type,
  type NotifType,
  type OutboxChannel,
} from "@gigwura/shared/enums";
import {
  registerNotificationTemplate,
  type NotificationParams,
} from "./outbox";
import { normalizeSmsParameter } from "./adapters";
export const NOTIF_TEMPLATES = Object.fromEntries(
  notif_type.map((type) => [
    type,
    { titleKey: `notif.${type}.title`, bodyKey: `notif.${type}.body` },
  ]),
) as Record<NotifType, { titleKey: string; bodyKey: string }>;
export type NotificationTranslator = (
  key: string,
  params: Record<string, string | number>,
) => string;
export function notificationHref(type: NotifType, params: NotificationParams) {
  if (
    type === "account_status" &&
    params.status === "export_ready" &&
    params.requestId
  )
    return `/settings/privacy?requestId=${encodeURIComponent(params.requestId)}`;
  if (type === "concierge_shortlist" && params.requestId)
    return `/concierge/${encodeURIComponent(params.requestId)}`;
  if (params.conversationId)
    return `/messages/${encodeURIComponent(params.conversationId)}`;
  if ((type === "offer_received" || type === "offer_status") && params.offerId)
    return `/messages/offers/${encodeURIComponent(params.offerId)}`;
  if (params.contractId)
    return `/workroom/${encodeURIComponent(params.contractId)}`;
  if (type === "proposal_status") return "/proposals";
  if (params.jobId) {
    if (type === "job_invited") return `/j/${encodeURIComponent(params.jobId)}`;
    if (["job_stale_nudge", "job_status", "proposal_received"].includes(type))
      return `/jobs/${encodeURIComponent(params.jobId)}`;
  }
  if (type.startsWith("payout") || type === "funds_available") return "/wallet";
  if (type === "verification_result") return "/onboarding/verify";
  if (type.startsWith("credential")) return "/profile/edit";
  if (type === "application_decided") return "/onboarding/status";
  if (type === "account_status") return "/settings";
  return "/notifications";
}
const subjectKeys: Partial<Record<NotifType, string>> = {
  verification_result: "verificationResult",
  proposal_received: "proposalReceived",
  offer_received: "offerReceived",
  milestone_funded: "milestoneFunded",
  delivery_submitted: "deliverySubmitted",
  auto_approve_reminder: "approvalReminder",
  payout_sent: "payoutSent",
  payout_failed: "payoutFailed",
  cycle_opened: "cycleOpened",
  request_received: "requestReceived",
};
const requiredParams: Partial<Record<NotifType, string[]>> = {
  contract_completed: ["title"],
  contract_ended: ["title"],
  retainer_paused: ["title"],
  retainer_resumed: ["title"],
  retainer_cancelled: ["title", "cycle"],
  job_invited: ["job"],
  job_stale_nudge: ["job"],
  job_status: ["job"],
  proposal_received: ["name", "job"],
  offer_received: ["name", "title", "date"],
  contract_started: ["name", "title"],
  requirements_needed: ["name", "title"],
  milestone_awaiting_funding: ["amount", "title"],
  milestone_funded: ["amount", "title"],
  delivery_submitted: ["name", "title", "date"],
  revision_requested: ["name", "title"],
  auto_approve_reminder: ["title", "date"],
  milestone_released: ["name", "title", "amount"],
  funds_available: ["amount"],
  payout_sent: ["amount", "method"],
  payout_failed: ["amount", "method"],
  cycle_opened: ["title", "amount", "date"],
  request_received: ["name", "title", "date"],
  request_status: ["title"],
  dispute_update: ["title"],
  review_received: ["name", "title"],
  review_prompt: ["name", "title"],
  message_received: ["name", "preview"],
  credential_result: ["body"],
  credential_expiring: ["body", "date"],
};
const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export function renderNotification(
  type: NotifType,
  params: NotificationParams,
  t: NotificationTranslator,
  appUrl: string,
  channel?: OutboxChannel,
) {
  const origin = new URL(appUrl);
  if (
    (origin.protocol !== "https:" &&
      !(
        origin.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(origin.hostname)
      )) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error(
      "Notification URL must be an HTTPS origin (HTTP only on localhost)",
    );
  const values = {
    name: "",
    title: "",
    job: "",
    date: "",
    amount: "",
    method: "",
    network: "",
    masked: "",
    preview: "",
    body: "",
    number: 1,
    count: 1,
    days: 1,
    status: "",
    state: "",
    decision: "",
    result: "",
    reason: "",
    type: "",
    ...params,
  };
  let subjectKey = subjectKeys[type]
    ? `email.${subjectKeys[type]}`
    : NOTIF_TEMPLATES[type].titleKey;
  if (type === "application_decided")
    subjectKey =
      params.decision === "approved"
        ? "email.applicationApproved"
        : params.decision === "changes_requested"
          ? "email.applicationChanges"
          : NOTIF_TEMPLATES[type].titleKey;
  if (type === "account_status" && params.status === "export_ready")
    subjectKey = "email.dataExport";
  if (type === "account_status" && params.status === "suspended")
    subjectKey = "email.accountSuspended";
  if (type === "dispute_update" && params.state === "decided")
    subjectKey = "email.disputeDecided";
  const contentReady = !requiredParams[type]?.some(
    (key) => params[key] === undefined || params[key] === "",
  );
  const subject = contentReady
    ? t(subjectKey, {
        ...values,
        resultLabel: t(NOTIF_TEMPLATES[type].titleKey, values),
      })
    : t("email.action", {});
  const body = contentReady
    ? t(NOTIF_TEMPLATES[type].bodyKey, values)
    : t("email.updateAvailable", {});
  const href = new URL(notificationHref(type, params), origin).href;
  const settings = new URL("/settings#notifications", origin).href;
  const action = t("email.action", values),
    preferences = t("email.preferences", values);
  const text = `${body}\n\n${action}: ${href}\n\n${preferences}: ${settings}`;
  const html = `<html><body style="margin:0;padding:24px;font:16px/1.6 Arial,sans-serif;color:#17251c"><main style="max-width:560px;margin:auto"><h1 style="font-size:24px">${escapeHtml(subject)}</h1><p>${escapeHtml(body)}</p><p><a style="color:#18543c" href="${escapeHtml(href)}">${escapeHtml(action)}</a></p><p style="font-size:12px"><a href="${escapeHtml(settings)}">${escapeHtml(preferences)}</a></p></main></body></html>`;
  if (channel === "email") return { subject, text, html };
  const smsKey =
    type === "milestone_funded"
      ? "paymentReceived"
      : type === "payout_sent"
        ? "payoutSent"
        : type === "payout_failed"
          ? "payoutFailed"
          : "disputeDecided";
  if (
    typeof params.networkKey === "string" &&
    [
      "common.network.MTN",
      "common.network.VOD",
      "common.network.ATL",
      "wallet.methods.bank",
    ].includes(params.networkKey)
  )
    values.network = t(params.networkKey, {});
  const smsValues = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      normalizeSmsParameter(value),
    ]),
  );
  smsValues.amount = normalizeSmsParameter(
    String(params.amountCedis ?? params.amount ?? "").replace(/^GH₵\s*/, ""),
  );
  const smsText = [
    "milestone_funded",
    "payout_sent",
    "payout_failed",
    "dispute_update",
  ].includes(type)
    ? contentReady
      ? t(`sms.${smsKey}`, smsValues)
      : t("email.updateAvailable", {})
    : undefined;
  return { subject, text, html, ...(smsText ? { smsText } : {}) };
}
export function configureNotificationTemplates(
  t: NotificationTranslator,
  appUrl: string,
) {
  for (const type of notif_type)
    registerNotificationTemplate(type, (params, channel) =>
      renderNotification(type, params, t, appUrl, channel),
    );
}
