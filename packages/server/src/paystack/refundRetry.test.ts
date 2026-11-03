import { expect, it, vi } from "vitest";
import { createPaystackClient } from "./client";
it("posts customer bank details to the existing refund ID using GHS", async () => {
  const fetcher = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          status: true,
          data: { id: 9001, status: "processing" },
        }),
        { status: 200 },
      ),
    ),
  );
  const client = createPaystackClient({
    secret: "sk_test_fixture",
    fetch: fetcher,
  });
  expect(
    await client.retryRefundWithCustomerDetails("9001", {
      accountNumber: "0123456789",
      bankId: "9",
    }),
  ).toEqual({ id: "9001", status: "processing" });
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url instanceof URL ? url.href : url).toBe(
    "https://api.paystack.co/refund/retry_with_customer_details/9001",
  );
  expect(options?.method).toBe("POST");
  if (typeof options?.body !== "string")
    throw new Error("Expected JSON request body");
  expect(JSON.parse(options.body)).toEqual({
    refund_account_details: {
      currency: "GHS",
      account_number: "0123456789",
      bank_id: "9",
    },
  });
  expect(() =>
    client.retryRefundWithCustomerDetails("../9001", {
      accountNumber: "0123456789",
      bankId: "9",
    }),
  ).toThrow();
  expect(fetcher).toHaveBeenCalledOnce();
});

it.each([123, "123", { id: 123 }, { id: "123" }])(
  "normalizes provider transaction identity from %j",
  async (transaction) => {
    const client = createPaystackClient({
      secret: "sk_test_fixture",
      fetch: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              status: true,
              data: [
                {
                  id: 9001,
                  status: "processed",
                  amount: 150000,
                  currency: "GHS",
                  transaction,
                },
              ],
            }),
          ),
        ),
    });
    expect(await client.listRefunds("123")).toEqual([
      {
        id: "9001",
        status: "processed",
        amount: 150000,
        currency: "GHS",
        transactionId: "123",
      },
    ]);
  },
);
