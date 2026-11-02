import { afterAll, beforeAll, expect, it } from "vitest";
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
  expect(await client.listRefunds("test-charge")).toHaveLength(1);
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
