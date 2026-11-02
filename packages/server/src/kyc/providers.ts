import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { hashIdentifier, verifyHmacHex } from "../crypto";
import { normaliseGhanaCard } from "./ghanaCard";
import { recordProviderUnavailable } from "./incidents";
import { parseProviderPayload, resultSchema } from "./results";
import type { KycProvider, KycResult, KycSessionInput } from "./types";

export class KycSignatureError extends Error {
  constructor() {
    super("Invalid verification signature");
    this.name = "KycSignatureError";
  }
}
export function mockSecret(): string {
  return (
    process.env.KYC_MOCK_SECRET || hashIdentifier("gigwura:kyc:mock-webhook:v1")
  );
}
export function signMockResult(rawBody: Buffer, secret = mockSecret()): string {
  if (secret.length < 32) throw new Error("Mock webhook secret is too short");
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}
export function mockResult(
  input: Pick<
    KycSessionInput,
    "verificationId" | "idNumber" | "givenNames" | "lastName"
  >,
): KycResult {
  const digit = normaliseGhanaCard(input.idNumber).at(-1);
  const base = {
    verificationRef: input.verificationId,
    providerJobId: `mock_${input.verificationId}`,
  };
  const reasons: Record<string, KycResult["reason"]> = {
    "1": "id_not_found",
    "2": "face_mismatch",
    "3": "spoof",
    "5": "unusable_image",
    "6": "service_unavailable",
  };
  const reason = reasons[digit!];
  return resultSchema.parse({
    ...base,
    outcome:
      digit === "4"
        ? "attention"
        : ["1", "2", "3"].includes(digit!)
          ? "block"
          : ["5", "6"].includes(digit!)
            ? "error"
            : "clear",
    ...(reason ? { reason } : {}),
    verifiedName:
      digit === "7"
        ? "Different Authority Person"
        : `${input.givenNames} ${input.lastName}`,
    rawResultCode: `mock_${digit}`,
  });
}
export function createMockProvider(secret = mockSecret()): KycProvider {
  if (secret.length < 32) throw new Error("Mock webhook secret is too short");
  // Ephemeral, safe projections only. A cold start falls back to retry/manual review.
  const results = new Map<string, { result: KycResult; expires: number }>();
  return {
    name: "mock",
    createSession(input) {
      for (const [key, value] of results)
        if (value.expires < Date.now()) results.delete(key);
      const result = mockResult(input);
      results.set(result.providerJobId, {
        result,
        expires: Date.now() + 86_400_000,
      });
      return Promise.resolve({
        token: `mock_${input.verificationId}`,
        sdk: "mock",
      });
    },
    parseWebhook({ headers, rawBody }) {
      if (
        !verifyHmacHex(
          rawBody,
          headers.get("x-mock-signature"),
          secret,
          "sha256",
        )
      )
        throw new KycSignatureError();
      return Promise.resolve(
        resultSchema.parse(JSON.parse(rawBody.toString("utf8"))),
      );
    },
    fetchResult(providerJobId) {
      return Promise.resolve(results.get(providerJobId)?.result ?? null);
    },
  };
}
export function verifySmileSignature(
  headers: Headers,
  apiKey: string,
  partnerId: string,
  now = Date.now(),
): boolean {
  const timestamp = headers.get("response-timestamp") ?? "",
    supplied = headers.get("response-signature") ?? "";
  const parsed = Date.parse(timestamp);
  if (
    !apiKey ||
    !partnerId ||
    !Number.isFinite(parsed) ||
    Math.abs(now - parsed) > 300_000
  )
    return false;
  if (!/^[A-Za-z0-9+/]{43}=$/.test(supplied)) return false;
  const received = Buffer.from(supplied, "base64");
  const expected = createHmac("sha256", apiKey)
    .update(timestamp + partnerId + "sid_request")
    .digest();
  return (
    received.length === expected.length &&
    received.toString("base64") === supplied &&
    timingSafeEqual(received, expected)
  );
}
export function createSmileIdProvider(config: {
  partnerId: string;
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  onUnavailable?: (reason: "wallet" | "provider") => Promise<void>;
}): KycProvider {
  if (!/^[1-9]\d*$/.test(config.partnerId) || !config.apiKey)
    throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
  const base = config.baseUrl ?? "https://testapi.smileidentity.com";
  const origin = new URL(base);
  if (
    base !== origin.origin ||
    !(
      base === "https://testapi.smileidentity.com" ||
      ["127.0.0.1", "localhost"].includes(origin.hostname)
    )
  )
    throw new Error("V1 KYC requires the sandbox or a local test server");
  const request = config.fetch ?? fetch;
  async function call(path: string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await request(base + path, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
    }
    if (response.status === 429) throw new DomainError("RATE_LIMITED");
    if (response.status === 422 || response.status === 400)
      throw new DomainError("VALIDATION");
    if (!response.ok) {
      await config.onUnavailable?.(
        response.status === 402 ? "wallet" : "provider",
      );
      throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
    }
    return response;
  }
  async function token(form?: FormData) {
    const response = await call("/v3/token", {
      method: "POST",
      headers: {
        "smileid-partner-id": config.partnerId,
        "smileid-api-key": config.apiKey,
      },
      ...(form ? { body: form } : {}),
    });
    try {
      return z
        .object({ token: z.string().min(1).max(16000) })
        .parse(await response.json()).token;
    } catch {
      throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
    }
  }
  return {
    name: "smileid",
    async createSession(input) {
      const callback = new URL(input.callbackUrl);
      if (
        callback.protocol !== "https:" ||
        callback.username ||
        callback.password
      )
        throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
      const form = new FormData();
      form.set("product", "biometric_kyc");
      form.set("user_id", input.userId);
      form.set(
        "partner_params",
        JSON.stringify({ job_ref: input.verificationId }),
      );
      form.set(
        "payload",
        JSON.stringify({
          country: "GH",
          id_type: "GHANA_CARD",
          id_number: normaliseGhanaCard(input.idNumber),
          given_names: input.givenNames,
          last_name: input.lastName,
          ...(input.email
            ? { email: input.email }
            : { phone_number: input.phoneE164 }),
          callback_url: input.callbackUrl,
          consent: {
            granted: true,
            granted_at: input.consentAt.toISOString(),
            notice_language: "EN",
            notice_privacy_policy_url: callback.origin + "/legal/privacy",
          },
        }),
      );
      return { token: await token(form), sdk: "smileid-web" };
    },
    parseWebhook({ headers, rawBody }) {
      if (!verifySmileSignature(headers, config.apiKey, config.partnerId))
        throw new KycSignatureError();
      return Promise.resolve(
        parseProviderPayload(JSON.parse(rawBody.toString("utf8"))),
      );
    },
    async fetchResult(providerJobId) {
      if (!/^job_[0-9a-z]{26}$/.test(providerJobId))
        throw new DomainError("VALIDATION");
      const headers = {
        "SmileID-Partner-ID": config.partnerId,
        "SmileID-Token": await token(),
      };
      const response = await call(`/v3/status/${providerJobId}`, { headers });
      const body = z
        .object({
          job_id: z.literal(providerJobId),
          status: z.enum([
            "processing",
            "clear",
            "block",
            "attention",
            "error",
          ]),
        })
        .parse(await response.json());
      if (body.status !== "processing")
        await call(`/v3/replay/${providerJobId}`, { method: "POST", headers });
      // Status contains no verified identity. Only the signed replay can approve KYC.
      return null;
    },
  };
}
let configured: KycProvider | undefined;
export function getKycProvider(): KycProvider {
  if (configured) return configured;
  if (process.env.KYC_PROVIDER === "mock")
    return (configured = createMockProvider());
  if (
    process.env.KYC_PROVIDER === "smileid" &&
    process.env.SMILEID_ENV === "sandbox"
  )
    return (configured = createSmileIdProvider({
      partnerId: process.env.SMILEID_PARTNER_ID ?? "",
      apiKey: process.env.SMILEID_API_KEY ?? "",
      onUnavailable: recordProviderUnavailable,
    }));
  throw new DomainError("KYC_PROVIDER_UNAVAILABLE");
}
