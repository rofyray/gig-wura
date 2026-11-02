import { createHmac } from "node:crypto";
import { describe, it, expect, vi } from "vitest";
import {
  parseWebhookArgs,
  signedWebhook,
  simulateWebhook,
} from "./webhook-simulator";

const secret = "sk_test_local_simulator_only";
const options = parseWebhookArgs([
  "charge.success",
  "--ref",
  "gw-ms-local-1",
  "--amount",
  "152925",
]);

describe("local webhook simulation", () => {
  it("signs the exact request bytes with SHA512 and GHS integer money", () => {
    const result = signedWebhook(options, secret);
    expect(result.signature).toBe(
      createHmac("sha512", secret).update(result.body).digest("hex"),
    );
    expect(JSON.parse(result.body)).toMatchObject({
      event: "charge.success",
      data: {
        reference: "gw-ms-local-1",
        amount: 152925,
        currency: "GHS",
        status: "success",
        domain: "test",
      },
    });
  });

  it("uses the documented refund callback shape without inventing an API refund ID", () => {
    const pending = parseWebhookArgs(["refund.pending", "--ref", "gw-ms-test"]);
    const data = (
      JSON.parse(signedWebhook(pending, secret).body) as {
        data: Record<string, unknown>;
      }
    ).data;
    expect(data).toMatchObject({
      transaction_reference: "gw-ms-test",
      refund_reference: null,
      amount: "152925",
      status: "pending",
    });
    expect(data).not.toHaveProperty("id");
    expect(data).not.toHaveProperty("reference");
    const processed = parseWebhookArgs([
      "refund.processed",
      "--ref",
      "gw-ms-test",
      "--refund-reference",
      "processor-ref",
    ]);
    expect(
      (
        JSON.parse(signedWebhook(processed, secret).body) as {
          data: Record<string, unknown>;
        }
      ).data.refund_reference,
    ).toBe("processor-ref");
  });

  it("replays identical bytes and signature for --dup", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(new Response(null, { status: 200 })),
      );
    expect(
      await simulateWebhook({ ...options, duplicate: true }, secret, request),
    ).toEqual([200, 200]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0]?.[1]?.body).toBe(
      request.mock.calls[1]?.[1]?.body,
    );
    expect(request.mock.calls[0]?.[1]?.headers).toEqual(
      request.mock.calls[1]?.[1]?.headers,
    );
    expect(request.mock.calls[0]?.[1]?.redirect).toBe("error");
  });

  it("can deliberately send an invalid signature without mutating the event", () => {
    const result = signedWebhook({ ...options, badSignature: true }, secret);
    expect(result.signature).toBe("0".repeat(128));
    expect(result.signature).not.toBe(
      createHmac("sha512", secret).update(result.body).digest("hex"),
    );
    expect(JSON.parse(result.body)).toMatchObject({ event: "charge.success" });
  });

  it.each(["", "sk_live_do_not_send_this", "pk_test_not_a_secret"])(
    "rejects non-test signing credentials before sending",
    async (invalidSecret) => {
      const request = vi.fn<typeof fetch>();
      await expect(
        simulateWebhook(options, invalidSecret, request),
      ).rejects.toThrow("test-mode secret");
      expect(request).not.toHaveBeenCalled();
    },
  );

  it.each([
    "https://api.paystack.co/api/webhooks/paystack",
    "http://127.0.0.1.evil.test/api/webhooks/paystack",
    "http://localhost/api/paystack/transfer-approval",
    "http://localhost/api/webhooks/paystack?target=remote",
  ])("refuses destination %s before sending", async (url) => {
    const request = vi.fn<typeof fetch>();
    await expect(
      simulateWebhook({ ...options, url }, secret, request),
    ).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it.each(["0", "-1", "1.5", "Infinity", "9007199254740992"])(
    "rejects invalid amount %s",
    (amount) => {
      expect(() =>
        parseWebhookArgs([
          "charge.success",
          "--ref",
          "gw-test",
          "--amount",
          amount,
        ]),
      ).toThrow();
    },
  );

  it("derives status from event and rejects contradictory status flags", () => {
    expect(
      parseWebhookArgs([
        "transfer.failed",
        "--ref",
        "gw-po-test",
        "--status",
        "failed",
      ]).event,
    ).toBe("transfer.failed");
    expect(() =>
      parseWebhookArgs([
        "charge.success",
        "--ref",
        "gw-ms-test",
        "--status",
        "failed",
      ]),
    ).toThrow();
    expect(() =>
      parseWebhookArgs(["charge.failed", "--ref", "gw-ms-test"]),
    ).toThrow();
  });

  it("fails on rejection without exposing the response body or reporting success", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockImplementation(() =>
        Promise.resolve(
          new Response("secret-canary-never-log", { status: 401 }),
        ),
      );
    await expect(
      simulateWebhook({ ...options, duplicate: true }, secret, request),
    ).rejects.toThrow("handler rejected");
    expect(request).toHaveBeenCalledTimes(1);
  });
});
