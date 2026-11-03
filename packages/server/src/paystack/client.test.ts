import { afterAll, beforeAll, expect, it } from "vitest";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { createPaystackMock } from "../../../../e2e/mocks/paystack";
import { createPaystackClient, isInconclusive, PaystackError } from "./client";
const mock = createPaystackMock();
let client: ReturnType<typeof createPaystackClient>;
beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, "127.0.0.1", r));
  const address = mock.address();
  if (!address || typeof address === "string")
    throw new Error("Missing mock address");
  client = createPaystackClient({
    secret: "sk_test_gigwura_mock",
    baseUrl: `http://127.0.0.1:${address.port}`,
    timeoutMs: 100,
  });
});
afterAll(async () => {
  mock.closeAllConnections();
  await new Promise<void>((r, j) => mock.close((e) => (e ? j(e) : r())));
});
it("initializes GHS and verifies a typed charge without retaining provider PII", async () => {
  const result = await client.initialize({
    email: "test@example.invalid",
    amountPesewas: 152925,
    reference: "test-charge",
    metadata: {},
  });
  expect(result.reference).toBe("test-charge");
  const charge = await client.verify("test-charge");
  expect(charge).toMatchObject({
    amount: 152925,
    currency: "GHS",
    status: "success",
  });
  expect(charge).not.toHaveProperty("metadata");
  expect(await client.listTransactions(new Date().toISOString())).toMatchObject(
    [{ reference: "test-charge", status: "success" }],
  );
});
it("lists providers, resolves names, creates recipients and sends GHS transfers/refunds", async () => {
  expect(await client.listBanks("mobile_money")).toHaveLength(1);
  expect(await client.resolveAccount("0551234987", "MTN")).toMatchObject({
    account_name: "Adjoa Mensah",
  });
  const recipient = await client.createRecipient({
    type: "mobile_money",
    name: "Adjoa Mensah",
    account_number: "0551234987",
    bank_code: "MTN",
  });
  expect(
    (
      await client.transfer({
        amountPesewas: 1000,
        recipient: recipient.recipient_code,
        reference: "gw-po-test-reference",
        reason: "GigWura payout",
      })
    ).status,
  ).toBe("success");
  expect((await client.verifyTransfer("gw-po-test-reference")).amount).toBe(
    1000,
  );
  expect(await client.balance()).toMatchObject([{ currency: "GHS" }]);
  expect(
    (
      await client.refund({
        transaction: "test-charge",
        amountPesewas: 1000,
        merchantNote: "gw-refund:test",
      })
    ).status,
  ).toBe("processed");
  expect(
    await client.listRefunds((await client.verify("test-charge")).id),
  ).toHaveLength(1);
  expect(await client.listTransactions(new Date().toISOString())).toHaveLength(
    1,
  );
  expect(await client.listTransfers(new Date().toISOString())).toHaveLength(1);
});
it("classifies timeouts and network failures as inconclusive, not confirmed rejection", async () => {
  mock.scenarios.set("timeout-reference", "timeout");
  await expect(client.verify("timeout-reference")).rejects.toSatisfy(
    isInconclusive,
  );
  await expect(client.verify("missing")).rejects.toMatchObject({
    http: 404,
    inconclusive: false,
  });
  expect(isInconclusive(new Error("secret provider payload"))).toBe(false);
  expect(new PaystackError(500, true).message).not.toContain("secret");
});
it("fails closed on live keys, arbitrary credential destinations and unsafe amounts", () => {
  expect(() =>
    createPaystackClient({ secret: "sk_live_not_allowed" }),
  ).toThrow();
  expect(() =>
    createPaystackClient({
      secret: "sk_test_key",
      baseUrl: "https://example.com",
    }),
  ).toThrow();
  expect(() =>
    client.transfer({
      amountPesewas: 1.5,
      recipient: "RCP",
      reference: "ref",
      reason: "payout",
    }),
  ).toThrow();
});

it.each([
  "failed",
  "abandoned",
  "pending",
  "amount_mismatch",
  "currency_mismatch",
] as const)("mock drives the %s collection outcome", async (scenario) => {
  const reference = `selftest-${scenario}`;
  await client.initialize({
    email: "test@example.invalid",
    amountPesewas: 152925,
    reference,
    metadata: {},
  });
  mock.scenarios.set(reference, scenario);
  const result = await client.verify(reference);
  expect(result.status).toBe(
    ["failed", "abandoned", "pending"].includes(scenario)
      ? scenario
      : "success",
  );
  expect(result.amount).toBe(scenario === "amount_mismatch" ? 152926 : 152925);
  expect(result.currency).toBe(
    scenario === "currency_mismatch" ? "NGN" : "GHS",
  );
});
it("mock preserves same-reference transfers and exposes refund recovery markers", async () => {
  const reference = "selftest-transfer";
  mock.scenarios.set(reference, "transfer_failed");
  const args = {
    reference,
    amountPesewas: 1000,
    recipient: "RCP_test",
    reason: "Selftest",
  };
  const first = await client.transfer(args);
  mock.scenarios.set(reference, "success");
  expect(await client.transfer(args)).toEqual(first);
  expect(first.status).toBe("failed");
  await client.initialize({
    email: "test@example.invalid",
    amountPesewas: 2000,
    reference: "selftest-refund",
    metadata: {},
  });
  mock.scenarios.set("selftest-refund", "refund_needs_attention");
  const refund = await client.refund({
    transaction: "selftest-refund",
    amountPesewas: 1000,
    merchantNote: "gw-refund:selftest",
  });
  expect(refund.status).toBe("needs-attention");
  expect(
    await client.listRefunds((await client.verify("selftest-refund")).id),
  ).toMatchObject([{ id: refund.id, merchant_note: "gw-refund:selftest" }]);
});
it("mock emits exact raw-byte SHA512 signatures to local callbacks", async () => {
  let received: { raw: string; signature: string | undefined } | undefined;
  const receiver = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received = {
        raw: Buffer.concat(chunks).toString(),
        signature: request.headers["x-paystack-signature"] as
          string | undefined,
      };
      response.writeHead(200).end();
    });
  });
  await new Promise<void>((resolve) =>
    receiver.listen(0, "127.0.0.1", resolve),
  );
  try {
    const address = receiver.address();
    if (!address || typeof address === "string")
      throw new Error("Receiver unavailable");
    const response = await mock.emitWebhook(
      "charge.success",
      { reference: "selftest", amount: 152925, currency: "GHS" },
      `http://127.0.0.1:${address.port}/api/webhooks/paystack`,
    );
    expect(response.status).toBe(200);
    await response.body?.cancel();
    expect(received?.signature).toBe(
      createHmac("sha512", "sk_test_gigwura_mock")
        .update(received!.raw)
        .digest("hex"),
    );
    expect(JSON.parse(received!.raw)).toMatchObject({
      event: "charge.success",
      data: { reference: "selftest", currency: "GHS" },
    });
    await expect(
      mock.emitWebhook("charge.success", {}, "https://example.com"),
    ).rejects.toThrow("localhost");
  } finally {
    receiver.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      receiver.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

it("mock retries only a needs-attention refund with bank details and retains its provider identity", async () => {
  const reference = "selftest-refund-retry";
  await client.initialize({
    email: "test@example.invalid",
    amountPesewas: 2000,
    reference,
    metadata: {},
  });
  mock.scenarios.set(reference, "refund_needs_attention");
  const refund = await client.refund({
    transaction: reference,
    amountPesewas: 1000,
    merchantNote: "gw-refund:retry",
  });
  expect(
    (await client.listBanks()).find((bank) => bank.id === "9"),
  ).toMatchObject({ name: "GCB Bank" });
  const result = await client.retryRefundWithCustomerDetails(refund.id, {
    bankId: "9",
    accountNumber: "0123456789",
  });
  expect(result).toMatchObject({
    id: refund.id,
    status: "processed",
    amount: 1000,
    currency: "GHS",
  });
  expect(
    await client.listRefunds((await client.verify(reference)).id),
  ).toHaveLength(1);
  await expect(
    client.retryRefundWithCustomerDetails(refund.id, {
      bankId: "9",
      accountNumber: "0123456789",
    }),
  ).rejects.toMatchObject({ http: 400 });
});
