export type SmileResult =
  | { status: "success"; product: string; value: unknown }
  | { status: "failure"; product: string; error: unknown }
  | { status: "cancelled"; product: string };
export interface SmileConfig {
  token: string;
  product: "biometric_kyc";
  environment: "live" | "sandbox";
  callback_url: string;
  partner_details: {
    name: string;
    logo_url: string;
    partner_id: string;
    policy_url: string;
    theme_color: string;
  };
  /** v12 invokes this notification without arguments; job data is only in onResult. */
  onSuccess?: () => void;
  onResult: (result: SmileResult) => void;
  onClose: () => void;
  onError: (error: unknown) => void;
}
const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
/** A browser result can only nominate a pending job. Signed server evidence decides verification. */
export function readSmileJob(
  result: unknown,
  expected: { verificationId: string; userId: string },
): string | null {
  const envelope = record(result);
  if (envelope?.status !== "success" || envelope.product !== "biometric_kyc")
    return null;
  const value = record(envelope.value);
  if (
    typeof value?.job_id !== "string" ||
    !/^job_[0-9a-z]{26}$/.test(value.job_id)
  )
    return null;
  if ("user_id" in value && value.user_id !== expected.userId) return null;
  if ("job_ref" in value && value.job_ref !== expected.verificationId)
    return null;
  if ("partner_params" in value) {
    const partner = record(value.partner_params);
    if (!partner) return null;
    if ("job_ref" in partner && partner.job_ref !== expected.verificationId)
      return null;
    if ("user_id" in partner && partner.user_id !== expected.userId)
      return null;
  }
  return value.job_id;
}
export function createSmileCaptureConfig(input: {
  token: string;
  environment: "live" | "sandbox";
  partnerId: string;
  origin: string;
  verificationId: string;
  userId: string;
  isCurrent: () => boolean;
  submitted: (jobId: string) => void;
  close: () => void;
  error: (error: unknown) => void;
}): SmileConfig {
  let reported = false;
  let closed = false;
  const active = () => input.isCurrent() && !reported && !closed;
  const close = () => {
    if (!active()) return;
    closed = true;
    input.close();
  };
  return {
    token: input.token,
    product: "biometric_kyc",
    environment: input.environment,
    callback_url: new URL("/api/webhooks/smileid", input.origin).href,
    partner_details: {
      name: "GigWura",
      logo_url: new URL("/icon-192.png", input.origin).href,
      partner_id: input.partnerId,
      policy_url: new URL("/legal/privacy", input.origin).href,
      theme_color: "#23211E",
    },
    onResult(result) {
      if (!active()) return;
      if (record(result)?.product !== "biometric_kyc") {
        input.error(new Error("Unexpected Smile capture result"));
        return;
      }
      if (result.status === "cancelled") return close();
      if (result.status === "failure") {
        input.error(result.error);
        close();
        return;
      }
      const jobId = readSmileJob(result, input);
      if (!jobId) {
        input.error(new Error("Invalid Smile capture result"));
        return;
      }
      reported = true;
      input.submitted(jobId);
    },
    onClose: close,
    onError(error) {
      if (active()) input.error(error);
    },
  };
}
