import "server-only";
import { z } from "zod";

const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const chargeSchema = z.object({
  id: z.union([z.number().int(), z.string()]).transform(String),
  reference: z.string(),
  status: z.enum([
    "success",
    "failed",
    "abandoned",
    "ongoing",
    "pending",
    "reversed",
    "processing",
    "queued",
  ]),
  amount,
  currency: z.string(),
  channel: z.string().default("unknown"),
  fees: amount,
  paid_at: z.string().nullable(),
});
const transferSchema = z.object({
  reference: z.string(),
  amount: amount.optional(),
  currency: z.string().optional(),
  status: z.enum([
    "pending",
    "otp",
    "success",
    "failed",
    "received",
    "reversed",
    "abandoned",
    "blocked",
    "rejected",
  ]),
  transfer_code: z.string().optional(),
});
const providerTransactionId = z
  .union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)])
  .transform(String);
const refundSchema = z
  .object({
    id: z.union([z.string(), z.number().int()]).transform(String),
    status: z.enum([
      "pending",
      "processing",
      "processed",
      "failed",
      "needs-attention",
    ]),
    merchant_note: z.string().optional(),
    amount: amount.optional(),
    currency: z.string().optional(),
    transaction: z
      .union([providerTransactionId, z.object({ id: providerTransactionId })])
      .optional(),
  })
  .transform(({ transaction, ...refund }) => ({
    ...refund,
    ...(transaction === undefined
      ? {}
      : {
          transactionId:
            typeof transaction === "string" ? transaction : transaction.id,
        }),
  }));
export type Charge = z.infer<typeof chargeSchema>;
export type Transfer = z.infer<typeof transferSchema>;
export type Refund = z.infer<typeof refundSchema>;
export class PaystackError extends Error {
  constructor(
    readonly http: number,
    readonly inconclusive: boolean,
    readonly code: "duplicate_reference" | undefined = undefined,
  ) {
    super(`Paystack request failed (${http || "network"})`);
    this.name = "PaystackError";
  }
}
export const isInconclusive = (error: unknown) =>
  error instanceof PaystackError && error.inconclusive;
export function createPaystackClient(options: {
  secret: string;
  baseUrl?: string | undefined;
  timeoutMs?: number;
  fetch?: typeof fetch;
}) {
  const base = new URL(options.baseUrl ?? "https://api.paystack.co");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (
    (!local && base.origin !== "https://api.paystack.co") ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  )
    throw new Error("Unsupported Paystack origin");
  if (
    !options.secret.startsWith("sk_test_") &&
    !(local && options.secret.startsWith("mock_"))
  )
    throw new Error("V1 requires a Paystack test key");
  const requestFetch = options.fetch ?? fetch;
  async function request<S extends z.ZodType>(
    path: string,
    schema: S,
    body?: unknown,
  ): Promise<z.output<S>> {
    let response: Response;
    try {
      response = await requestFetch(new URL(path, base), {
        method: body === undefined ? "GET" : "POST",
        redirect: "error",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${options.secret}`,
          "Content-Type": "application/json",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 2500),
      });
    } catch {
      throw new PaystackError(0, true);
    }
    if (!response.ok) {
      const error = z
        .object({ message: z.string() })
        .safeParse(await response.json().catch(() => null));
      const duplicate =
        error.success &&
        /^duplicate transaction reference[.!]?$/i.test(
          error.data.message.trim(),
        );
      throw new PaystackError(
        response.status,
        response.status >= 500 ||
          response.status === 408 ||
          response.status === 429,
        duplicate ? "duplicate_reference" : undefined,
      );
    }
    const envelope = z
      .object({ status: z.literal(true), data: z.unknown() })
      .safeParse(await response.json().catch(() => null));
    if (!envelope.success) throw new PaystackError(response.status, true);
    const parsed = schema.safeParse(envelope.data.data);
    if (!parsed.success) throw new PaystackError(response.status, true);
    return parsed.data;
  }
  return {
    initialize: (p: {
      email: string;
      amountPesewas: number;
      reference: string;
      callbackUrl?: string;
      metadata: Record<string, unknown>;
    }) =>
      request(
        "/transaction/initialize",
        z.object({
          authorization_url: z.string().url(),
          access_code: z.string(),
          reference: z.string(),
        }),
        {
          email: p.email,
          amount: String(amount.parse(p.amountPesewas)),
          currency: "GHS",
          reference: p.reference,
          callback_url: p.callbackUrl,
          channels: ["mobile_money", "card", "bank_transfer"],
          metadata: JSON.stringify(p.metadata),
        },
      ),
    verify: (reference: string) =>
      request(
        `/transaction/verify/${encodeURIComponent(reference)}`,
        chargeSchema,
      ),
    listTransactions: (from: string, page = 1) =>
      request(
        `/transaction?${new URLSearchParams({ from, perPage: "100", page: String(page) })}`,
        z.array(chargeSchema),
      ),
    listBanks: (type?: "mobile_money") =>
      request(
        `/bank?currency=GHS${type ? `&type=${type}` : ""}`,
        z.array(
          z.object({
            id: z
              .union([
                z.string().regex(/^\d+$/),
                z.number().int().nonnegative(),
              ])
              .transform(String)
              .optional(),
            name: z.string(),
            code: z.string(),
            slug: z.string().optional(),
            type: z.string(),
            active: z.boolean(),
          }),
        ),
      ),
    resolveAccount: (accountNumber: string, bankCode: string) =>
      request(
        `/bank/resolve?${new URLSearchParams({ account_number: accountNumber, bank_code: bankCode })}`,
        z.object({ account_name: z.string(), account_number: z.string() }),
      ),
    createRecipient: (p: {
      type: "mobile_money" | "ghipss";
      name: string;
      account_number: string;
      bank_code: string;
    }) =>
      request(
        "/transferrecipient",
        z.object({
          recipient_code: z.string(),
          details: z.object({
            account_name: z.string().nullable(),
            bank_name: z.string(),
          }),
        }),
        { ...p, currency: "GHS" },
      ),
    balance: () =>
      request(
        "/balance",
        z.array(z.object({ currency: z.string(), balance: amount })),
      ),
    transfer: (p: {
      amountPesewas: number;
      recipient: string;
      reference: string;
      reason: string;
    }) =>
      request("/transfer", transferSchema, {
        source: "balance",
        currency: "GHS",
        amount: amount.parse(p.amountPesewas),
        recipient: p.recipient,
        reference: p.reference,
        reason: p.reason,
      }),
    verifyTransfer: (reference: string) =>
      request(
        `/transfer/verify/${encodeURIComponent(reference)}`,
        transferSchema,
      ),
    listTransfers: (from: string, page = 1) =>
      request(
        `/transfer?${new URLSearchParams({ from, perPage: "100", page: String(page) })}`,
        z.array(transferSchema),
      ),
    refund: (p: {
      transaction: string;
      amountPesewas: number;
      merchantNote: string;
      customerNote?: string;
    }) =>
      request("/refund", refundSchema, {
        transaction: p.transaction,
        amount: amount.parse(p.amountPesewas),
        currency: "GHS",
        merchant_note: p.merchantNote,
        customer_note: p.customerNote,
      }),
    retryRefundWithCustomerDetails: (
      id: string,
      details: { accountNumber: string; bankId: string },
    ) =>
      request(
        `/refund/retry_with_customer_details/${z.string().regex(/^\d+$/).parse(id)}`,
        refundSchema,
        {
          refund_account_details: {
            currency: "GHS",
            account_number: z
              .string()
              .regex(/^\d{6,20}$/)
              .parse(details.accountNumber),
            bank_id: z.string().regex(/^\d+$/).parse(details.bankId),
          },
        },
      ),
    listRefunds: (transactionId: string, page = 1) =>
      request(
        `/refund?${new URLSearchParams({ transaction: z.string().regex(/^\d+$/).parse(transactionId), perPage: "100", page: String(page) })}`,
        z.array(refundSchema),
      ),
  };
}
export type PaystackClient = ReturnType<typeof createPaystackClient>;
export function configuredPaystack() {
  return createPaystackClient({
    secret: process.env.PAYSTACK_SECRET_KEY ?? "",
    baseUrl: process.env.PAYSTACK_BASE_URL,
  });
}
