import { test, expect } from "@playwright/test";
test("public payment config exposes only the approved fee and limit projection", async ({
  request,
}) => {
  const response = await request.get("/api/config/public");
  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  expect(body).toEqual({
    platformFeeBps: expect.any(Number),
    processingFeeBps: expect.any(Number),
    timers: {
      autoApproveDays: expect.any(Number),
      clearanceDays: expect.any(Number),
    },
    limits: {
      minMilestonePesewas: expect.any(Number),
      transferMinPesewas: expect.any(Number),
      momoSinglePayoutMaxPesewas: expect.any(Number),
    },
  });
  expect(response.headers()["cache-control"]).toContain("max-age=300");
});
test("payment status is private and payment callbacks reject unsigned input", async ({
  request,
}) => {
  expect(
    (await request.get("/api/securepay/status/unknown-reference")).status(),
  ).toBe(404);
  expect(
    (
      await request.post("/api/webhooks/paystack", {
        data: { event: "charge.success", data: { reference: "unsigned-test" } },
      })
    ).status(),
  ).toBe(401);
  expect(
    (
      await request.post("/api/paystack/transfer-approval", {
        data: {
          reference: "unknown",
          amount: 1000,
          recipient: { recipient_code: "RCP_unknown" },
        },
      })
    ).status(),
  ).toBe(400);
  expect((await request.post("/api/cron/reconcile")).status()).toBe(401);
});
