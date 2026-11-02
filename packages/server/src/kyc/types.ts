import type { KycStatus } from "@gigwura/shared/enums";

export interface KycSessionInput {
  verificationId: string;
  userId: string;
  idNumber: string;
  givenNames: string;
  lastName: string;
  email?: string;
  phoneE164?: string;
  consentAt: Date;
  callbackUrl: string;
}
export interface KycProvider {
  readonly name: "smileid" | "mock";
  createSession(
    input: KycSessionInput,
  ): Promise<{ token: string; sdk: "smileid-web" | "mock" }>;
  parseWebhook(request: {
    headers: Headers;
    rawBody: Buffer;
  }): Promise<KycResult>;
  fetchResult?(providerJobId: string): Promise<KycResult | null>;
}
export type KycReason =
  | "spoof"
  | "face_mismatch"
  | "id_not_found"
  | "unusable_image"
  | "authority_photo_unavailable"
  | "service_unavailable"
  | "internal";
export interface KycResult {
  providerJobId: string;
  verificationRef: string;
  outcome: "clear" | "attention" | "block" | "error";
  reason?: KycReason | undefined;
  verifiedName?: string | undefined;
  rawResultCode?: string | undefined;
}
export interface KycChecks {
  id_found?: boolean;
  face_match?: boolean;
  liveness_passed?: boolean;
  name_match?: "exact" | "partial" | "none";
  attempt_counted: boolean;
  reason?:
    | KycReason
    | "duplicate_id"
    | "timeout"
    | "provider_session_failed"
    | "capture_abandoned"
    | "capture_expired";
}
export interface MappedResult {
  status: KycStatus;
  checks: KycChecks;
  messageKey: string;
}
