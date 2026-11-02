import { createHmac, randomUUID, randomInt } from "node:crypto";
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { LocalToolError, localHttpUrl } from "./local-only";

const events = [
  "charge.success",
  "transfer.success",
  "transfer.failed",
  "transfer.reversed",
  "refund.pending",
  "refund.processing",
  "refund.needs-attention",
  "refund.processed",
  "refund.failed",
] as const;
type Event = (typeof events)[number];
export type WebhookOptions = {
  event: Event;
  reference: string;
  providerId?: number;
  refundReference?: string;
  amount: number;
  url: string;
  duplicate: boolean;
  badSignature: boolean;
};

export function parseWebhookArgs(args: string[]): WebhookOptions {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      ref: { type: "string" },
      "provider-id": { type: "string" },
      "refund-reference": { type: "string" },
      status: { type: "string" },
      amount: { type: "string", default: "152925" },
      url: {
        type: "string",
        default: "http://127.0.0.1:3000/api/webhooks/paystack",
      },
      dup: { type: "boolean", default: false },
      "bad-signature": { type: "boolean", default: false },
    },
  });
  const event = events.find((candidate) => candidate === positionals[0]);
  if (!event || positionals.length !== 1)
    throw new LocalToolError("Provide one supported Paystack webhook event");
  if (values.status && values.status !== event.split(".")[1])
    throw new LocalToolError("--status must match the selected event");
  if (!values.ref || !/^[A-Za-z0-9-]{1,100}$/.test(values.ref))
    throw new LocalToolError(
      "Provide --ref using only letters, digits and hyphens",
    );
  if (!/^\d+$/.test(values.amount))
    throw new LocalToolError("--amount must be positive integer pesewas");
  const amount = Number(values.amount);
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new LocalToolError("--amount must be positive integer pesewas");
  const providerId =
    values["provider-id"] === undefined
      ? undefined
      : Number(values["provider-id"]);
  if (
    providerId !== undefined &&
    (!/^\d+$/.test(values["provider-id"]!) ||
      !Number.isSafeInteger(providerId) ||
      providerId <= 0)
  )
    throw new LocalToolError("--provider-id must be a positive integer");
  const url = localHttpUrl(values.url);
  if (url.pathname !== "/api/webhooks/paystack")
    throw new LocalToolError(
      "The local destination must be /api/webhooks/paystack",
    );
  return {
    event,
    reference: values.ref,
    ...(providerId === undefined ? {} : { providerId }),
    ...(values["refund-reference"]
      ? { refundReference: values["refund-reference"] }
      : {}),
    amount,
    url: url.href,
    duplicate: values.dup,
    badSignature: values["bad-signature"],
  };
}

export function signedWebhook(options: WebhookOptions, secret: string) {
  if (!/^sk_test_[A-Za-z0-9_-]{8,}$/.test(secret))
    throw new LocalToolError(
      "PAYSTACK_SECRET_KEY must be an explicit test-mode secret",
    );
  // Use the event itself as the status authority; conflicting status flags are rejected by the CLI.
  const status = options.event.split(".")[1];
  const body = JSON.stringify({
    event: options.event,
    data: {
      ...(options.event.startsWith("refund.")
        ? {}
        : {
            id: options.providerId ?? randomInt(1, 2 ** 47),
            reference: options.reference,
          }),
      domain: "test",
      amount: options.event.startsWith("refund.")
        ? String(options.amount)
        : options.amount,
      currency: "GHS",
      status,
      ...(options.event.startsWith("charge.")
        ? {
            channel: "mobile_money",
            paid_at: new Date().toISOString(),
            fees: 0,
          }
        : {}),
      ...(options.event.startsWith("transfer.")
        ? {
            transfer_code: `TRF_${randomUUID().replaceAll("-", "")}`,
            source: "balance",
          }
        : {}),
      ...(options.event.startsWith("refund.")
        ? {
            transaction_reference: options.reference,
            refund_reference: options.refundReference ?? null,
          }
        : {}),
    },
  });
  return {
    body,
    signature: options.badSignature
      ? "0".repeat(128)
      : createHmac("sha512", secret).update(body).digest("hex"),
  };
}

export async function simulateWebhook(
  options: WebhookOptions,
  secret: string,
  request: typeof fetch = fetch,
) {
  // Re-validate destinations for callers importing the function directly.
  const validated = parseWebhookArgs([
    options.event,
    "--ref",
    options.reference,
    "--amount",
    String(options.amount),
    "--url",
    options.url,
    ...(options.providerId === undefined
      ? []
      : ["--provider-id", String(options.providerId)]),
    ...(options.refundReference
      ? ["--refund-reference", options.refundReference]
      : []),
    ...(options.duplicate ? ["--dup"] : []),
    ...(options.badSignature ? ["--bad-signature"] : []),
  ]);
  const { body, signature } = signedWebhook(validated, secret);
  const statuses: number[] = [];
  for (let attempt = 0; attempt < (validated.duplicate ? 2 : 1); attempt += 1) {
    const response = await request(validated.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": signature,
      },
      body,
    });
    statuses.push(response.status);
    await response.body?.cancel();
    if (!response.ok)
      throw new LocalToolError(
        "The local webhook handler rejected the simulated event",
      );
  }
  return statuses;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const options = parseWebhookArgs(process.argv.slice(2));
    const statuses = await simulateWebhook(
      options,
      process.env.PAYSTACK_SECRET_KEY ?? "",
    );
    console.log(
      `Delivered ${statuses.length} simulated local webhook request(s).`,
    );
  } catch (error) {
    console.error(
      error instanceof LocalToolError
        ? error.message
        : "Local webhook simulation failed; check the local handler and arguments",
    );
    process.exitCode = 1;
  }
}
