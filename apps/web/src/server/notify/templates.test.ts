import { assertSmsText } from "@gigwura/server/notify/adapters";
import { expect, it } from "vitest";
import { createTranslator } from "next-intl";
import catalogue from "../../../messages/en-GH.json";
import { notif_type } from "@gigwura/shared/enums";
import {
  NOTIF_TEMPLATES,
  notificationHref,
  renderNotification,
} from "@gigwura/server/notify/templates";
import { canonicalParams, smsAllowed } from "@gigwura/server/notify/outbox";
const t = createTranslator({
  locale: "en-GH",
  messages: catalogue,
  onError(error) {
    throw error;
  },
});
const params = {
  name: "Ama",
  title: "Monthly books",
  job: "Bookkeeping",
  amount: "50",
  method: "MTN",
  network: "MTN",
  masked: "***4567",
  date: "5 November",
  days: 2,
  count: 2,
  number: 1,
  cycle: 2,
  body: "ICAG",
  preview: "Please check",
  contractId: "contract-id",
};
it("routes identity and account notifications to the implemented screens", () => {
  expect(notificationHref("verification_result", {})).toBe(
    "/onboarding/verify",
  );
  expect(notificationHref("credential_result", {})).toBe("/profile/edit");
  expect(notificationHref("credential_expiring", {})).toBe("/profile/edit");
  expect(notificationHref("application_decided", {})).toBe(
    "/onboarding/status",
  );
  expect(notificationHref("account_status", {})).toBe("/settings");
});
it("routes job invitations and owner updates to their separate audiences", () => {
  expect(notificationHref("job_invited", { jobId: "job-1" })).toBe("/j/job-1");
  expect(notificationHref("job_stale_nudge", { jobId: "job-1" })).toBe(
    "/jobs/job-1",
  );
  expect(notificationHref("job_status", { jobId: "job-1" })).toBe(
    "/jobs/job-1",
  );
  expect(notificationHref("proposal_received", { jobId: "job-1" })).toBe(
    "/jobs/job-1",
  );
  expect(notificationHref("proposal_status", { jobId: "job-1" })).toBe(
    "/proposals",
  );
  expect(notificationHref("job_invited", { jobId: "//elsewhere.test" })).toBe(
    "/j/%2F%2Felsewhere.test",
  );
});
it.each(notif_type)(
  "renders %s with plain text, escaped HTML and preferences link",
  (type) => {
    expect(NOTIF_TEMPLATES[type]).toBeDefined();
    const result = renderNotification(
      type,
      params,
      (key, values) => t(key as Parameters<typeof t>[0], values),
      "https://gigwura.test",
    );
    expect(result.subject).not.toMatch(/\{|undefined/);
    expect(result.text).toContain("https://gigwura.test/");
    expect(result.html).toContain("/settings#notifications");
    expect(result).toMatchSnapshot();
  },
);
it("escapes untrusted preview and pins links to the app origin", () => {
  const result = renderNotification(
    "message_received",
    {
      ...params,
      preview: '<img src=x onerror="evil()">',
      conversationId: "//evil.test",
    },
    (key, values) => t(key as Parameters<typeof t>[0], values),
    "https://gigwura.test",
  );
  expect(result.html).not.toContain("<img");
  expect(result.text).toContain(
    "https://gigwura.test/messages/%2F%2Fevil.test",
  );
});
it.each(["application_submitted", "availability_restored", "export_ready"])(
  "renders AUTH account state %s",
  (state) => {
    const result = renderNotification(
      "account_status",
      canonicalParams("account_status", { state, requestId: "request-1" }),
      (key, values) => t(key as Parameters<typeof t>[0], values),
      "https://gigwura.test",
    );
    expect(result.text).not.toContain("There's an update");
    if (state === "export_ready")
      expect(result.text).toContain("/settings/privacy?requestId=request-1");
  },
);
it("maps AUTH application decision and permits only explicit money SMS", () => {
  expect(
    canonicalParams("application_decided", { state: "approved" }),
  ).toMatchObject({ decision: "approved" });
  expect(smsAllowed("payout_failed", {})).toBe(true);
  expect(smsAllowed("dispute_update", { state: "decided" })).toBe(true);
  expect(smsAllowed("dispute_update", { state: "under_review" })).toBe(false);
  expect(smsAllowed("application_decided", { state: "approved" })).toBe(false);
});
it("formats numeric pesewas once and keeps SMS amount in cedis", () => {
  const normalized = canonicalParams("milestone_funded", {
    ...params,
    amount: 5050,
  });
  expect(normalized.amount).toBe("GH₵ 50.50");
  const result = renderNotification(
    "milestone_funded",
    normalized,
    (key, values) => t(key as Parameters<typeof t>[0], values),
    "https://gigwura.test",
  );
  expect(result.text).toContain("GH₵ 50.50");
  expect(result.smsText).toContain("GHS 50.50");
  expect(result.smsText).not.toContain("5050");
});
it("falls back to an actionable update when legacy event details are absent", () => {
  const result = renderNotification(
    "payout_sent",
    { amount: "GH₵ 50.00" },
    (key, values) => t(key as Parameters<typeof t>[0], values),
    "https://gigwura.test",
  );
  expect(result.text).toContain("Open GigWura to see this update.");
  expect(result.text).not.toContain("was sent to .");
});
it.each([
  "https://user:password@gigwura.test",
  "https://gigwura.test/path",
  "https://gigwura.test?next=evil",
  "http://gigwura.test",
  "file://localhost/",
])("rejects unsafe configured origins: %s", (origin) => {
  expect(() =>
    renderNotification(
      "message_received",
      params,
      (key, values) => t(key as Parameters<typeof t>[0], values),
      origin,
    ),
  ).toThrow();
});
it("normalizes backticks and non-GSM characters in SMS without changing email content", () => {
  const title = "Fix `SUM` café 👋";
  const result = renderNotification(
    "milestone_funded",
    { ...params, title },
    (key, values) => t(key as Parameters<typeof t>[0], values),
    "https://gigwura.test",
  );
  expect(result.text).toContain(title);
  expect(result.smsText).toContain("Fix 'SUM' cafe");
  expect(result.smsText).not.toContain("`");
  expect(() => assertSmsText(result.smsText!)).not.toThrow();
});
it("email rendering never loads or validates the SMS template", () => {
  const result = renderNotification(
    "milestone_funded",
    { ...params, title: "Fix `SUM`" },
    (key, values) => {
      if (key.startsWith("sms.")) throw new Error("SMS unavailable");
      return t(key as Parameters<typeof t>[0], values);
    },
    "https://gigwura.test",
    "email",
  );
  expect(result.text).toContain("Fix `SUM`");
  expect(result.smsText).toBeUndefined();
});

it("links a concierge shortlist to its owner-protected request", () => {
  expect(
    notificationHref("concierge_shortlist", { requestId: "request-1" }),
  ).toBe("/concierge/request-1");
  expect(
    notificationHref("concierge_shortlist", { requestId: "//elsewhere.test" }),
  ).toBe("/concierge/%2F%2Felsewhere.test");
});

it("includes a translated proposal decline reason without exposing internal reason codes", () => {
  const values = canonicalParams("proposal_status", {
    job: "Bookkeeping",
    status: "declined",
    reason: "timing",
  });
  const notice = renderNotification(
    "proposal_status",
    values,
    (key, params) => t(key as Parameters<typeof t>[0], params),
    "https://gigwura.test",
    "email",
  );
  expect(notice.text).toContain("The timing didn't work for the client.");
  expect(notice.text).not.toContain("reason:");
  expect(
    canonicalParams("proposal_status", { status: "shortlisted" }).reason,
  ).toBe("");
});

it.each(notif_type)("has a settings label for notification %s", (type) => {
  const label = t(`settings.notificationTypes.${type}`);
  expect(label).toBeTruthy();
  expect(label).not.toContain("settings.notificationTypes.");
});

it("retainer cancellation names the final cycle and links to its workroom", () => {
  const result = renderNotification(
    "retainer_cancelled",
    params,
    (key, values) => t(key as Parameters<typeof t>[0], values),
    "https://gigwura.test",
    "email",
  );
  expect(result.text).toContain("Monthly books ends after month 2.");
  expect(result.text).toContain("/workroom/contract-id");
});

it("routes offer notifications to participant-guarded acceptance", () => {
  expect(
    notificationHref("offer_received", { offerId: "offer-1", jobId: "job-1" }),
  ).toBe("/messages/offers/offer-1");
  expect(notificationHref("offer_status", { offerId: "//external.test" })).toBe(
    "/messages/offers/%2F%2Fexternal.test",
  );
  expect(
    notificationHref("offer_received", {
      offerId: "offer-1",
      conversationId: "pair-1",
    }),
  ).toBe("/messages/pair-1");
});
