import { z } from "zod";
import type { KycResult, MappedResult } from "./types";

const nameTokens = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
export function nameMatch(
  authority: string,
  profile: string,
  surname: string,
): "exact" | "partial" | "none" {
  const a = new Set(nameTokens(authority)),
    p = new Set(nameTokens(profile)),
    s = nameTokens(surname);
  if (!a.size || !p.size) return "none";
  if (a.size === p.size && [...a].every((token) => p.has(token)))
    return "exact";
  return [...a].filter((token) => p.has(token)).length >= 2 &&
    s.length > 0 &&
    s.every((token) => a.has(token))
    ? "partial"
    : "none";
}
/** Payout names may omit middle names; the verified surname must still be present. */
export function matchesVerifiedPayoutName(
  verifiedName: string,
  accountName: string,
) {
  const surname = nameTokens(verifiedName).at(-1) ?? "";
  return nameMatch(accountName, verifiedName, surname) !== "none";
}
const safeName = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[\p{L}\p{M} '\u2019.-]+$/u);
const jobId = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[A-Za-z0-9_-]+$/);
export const resultSchema = z.object({
  providerJobId: jobId,
  verificationRef: z.uuid(),
  outcome: z.enum(["clear", "attention", "block", "error"]),
  reason: z
    .enum([
      "spoof",
      "face_mismatch",
      "id_not_found",
      "unusable_image",
      "authority_photo_unavailable",
      "service_unavailable",
      "internal",
    ])
    .optional(),
  verifiedName: safeName.optional(),
  rawResultCode: z
    .string()
    .max(80)
    .regex(/^[a-z0-9_:]+$/)
    .optional(),
});

/** Select a small safe projection; raw provider data must never leave this function. */
export function parseProviderPayload(payload: unknown): KycResult {
  const body = z
    .object({
      product: z.literal("biometric_kyc"),
      status: z.enum(["clear", "attention", "block", "error"]),
      reason: z.string().max(100).nullish(),
      message: z.string().max(1000).nullish(),
      job_id: jobId.optional(),
      partner_params: z.object({ job_ref: z.uuid(), job_id: jobId.optional() }),
      id_fields: z
        .object({
          full_name: safeName.or(z.literal("")).nullish(),
          first_name: safeName.or(z.literal("")).nullish(),
          other_names: safeName.or(z.literal("")).nullish(),
          last_name: safeName.or(z.literal("")).nullish(),
        })
        .nullish(),
    })
    .parse(payload);
  const reasons: Record<string, KycResult["reason"]> = {
    spoof_detected: "spoof",
    face_verification_failed: "face_mismatch",
    identifier_not_found: "id_not_found",
    identifier_invalid: "id_not_found",
    service_unavailable: "service_unavailable",
    internal_error: "internal",
    authority_photo_unavailable: "authority_photo_unavailable",
  };
  let reason = body.reason ? (reasons[body.reason] ?? "internal") : undefined;
  if (body.reason === "image_unavailable_or_invalid")
    reason =
      body.message === "Error: ID authority photo not available."
        ? "authority_photo_unavailable"
        : "unusable_image";
  const verifiedName =
    body.id_fields?.full_name ||
    [
      body.id_fields?.first_name,
      body.id_fields?.other_names,
      body.id_fields?.last_name,
    ]
      .filter(Boolean)
      .join(" ");
  return resultSchema.parse({
    providerJobId: body.job_id ?? body.partner_params.job_id,
    verificationRef: body.partner_params.job_ref,
    outcome: body.status,
    reason,
    ...(verifiedName ? { verifiedName } : {}),
    rawResultCode: `${body.status}:${reason ?? "complete"}`,
  });
}
export function mapKycResult(
  result: KycResult,
  profileName: string,
): MappedResult {
  const match = nameMatch(
    result.verifiedName ?? "",
    profileName,
    profileName.trim().split(/\s+/).at(-1) ?? "",
  );
  const checks: MappedResult["checks"] = {
    attempt_counted: true,
    ...(result.reason ? { reason: result.reason } : {}),
  };
  if (result.outcome === "clear" && !result.reason)
    return {
      status: match === "none" ? "manual_review" : "verified",
      checks: {
        ...checks,
        id_found: true,
        face_match: true,
        liveness_passed: true,
        name_match: match,
      },
      messageKey:
        match === "none" ? "kyc.result.review" : "kyc.result.verified",
    };
  if (
    result.outcome === "attention" ||
    result.reason === "authority_photo_unavailable"
  )
    return { status: "manual_review", checks, messageKey: "kyc.result.review" };
  switch (result.reason) {
    case "spoof":
      return {
        status: "failed",
        checks: { ...checks, liveness_passed: false },
        messageKey: "kyc.result.livenessFailed",
      };
    case "face_mismatch":
      return {
        status: "failed",
        checks: { ...checks, face_match: false },
        messageKey: "kyc.result.faceNoMatch",
      };
    case "id_not_found":
      return {
        status: "failed",
        checks: { ...checks, id_found: false },
        messageKey: "kyc.result.idNotFound",
      };
    case "unusable_image":
      return {
        status: "failed",
        checks: { ...checks, attempt_counted: false },
        messageKey: "kyc.result.retakeSelfie",
      };
    default:
      return {
        status: "pending",
        checks: { ...checks, attempt_counted: false },
        messageKey: "kyc.result.providerDown",
      };
  }
}
