import { createHmac, randomUUID } from "node:crypto";
import { test, expect } from "./fixtures/auth";

test("signed verification callback updates only its owner and a replay is harmless", async ({
  request,
  db,
  asUser,
}) => {
  const actor = await asUser("akosua"),
    id = randomUUID(),
    jobId = `mock_${id}`;
  const pepper = process.env.HASH_PEPPER;
  if (!pepper)
    throw new Error("Local KYC fixture signing requires HASH_PEPPER");
  const mockKey =
    process.env.KYC_MOCK_SECRET ??
    createHmac("sha256", pepper)
      .update("gigwura:kyc:mock-webhook:v1")
      .digest("hex");
  const identityHash = createHmac("sha256", pepper).update(id).digest("hex");
  try {
    const { error } = await db.from("kyc_verifications").insert({
      id,
      user_id: actor.id,
      provider: "mock",
      provider_job_id: jobId,
      status: "pending",
      attempt: 1,
      consent_at: new Date().toISOString(),
      masked_id_number: "GHA-*******80-0",
      id_number_hash: identityHash,
    });
    if (error) throw new Error("KYC fixture setup failed");
    const payload = JSON.stringify({
      providerJobId: jobId,
      verificationRef: id,
      outcome: "clear",
      verifiedName: "Akosua Darko",
      rawResultCode: "mock_0",
      image_links: { selfie_image: "https://private-fixture.test/selfie.jpg" },
      id_number: "GHA-123456780-0",
    });
    const headers = {
      "Content-Type": "application/json",
      "x-mock-signature": createHmac("sha256", mockKey)
        .update(payload)
        .digest("hex"),
    };
    const first = await request.post("/api/webhooks/smileid", {
      headers,
      data: payload,
    });
    expect(first.status()).toBe(200);
    expect(await first.json()).toEqual({ status: "ok", duplicate: false });
    const repeat = await request.post("/api/webhooks/smileid", {
      headers,
      data: payload,
    });
    expect(await repeat.json()).toEqual({ status: "ok", duplicate: true });
    const { data: profile } = await db
      .from("freelancer_profiles")
      .select("kyc_status,badges")
      .eq("user_id", actor.id)
      .single();
    expect(profile?.kyc_status).toBe("verified");
    expect(profile?.badges).toEqual([]);
    const { data: notes } = await db
      .from("notifications")
      .select("params")
      .eq("user_id", actor.id)
      .eq("type", "verification_result");
    expect(notes).toHaveLength(1);
    const { data: rows } = await db
      .from("kyc_verifications")
      .select("*")
      .eq("id", id);
    expect(JSON.stringify(rows)).not.toMatch(
      /GHA-\d{9}-\d|private-fixture\.test|selfie_image/,
    );
  } finally {
    await db.from("notification_outbox").delete().eq("user_id", actor.id);
    await db.from("notifications").delete().eq("user_id", actor.id);
    await db.from("scheduled_tasks").delete().eq("ref_id", id);
    await db
      .from("webhook_events")
      .delete()
      .like("dedupe_key", `smileid:${jobId}:%`);
    await db.from("kyc_verifications").delete().eq("id", id);
  }
});
test("verification callback cannot be triggered with GET", async ({
  request,
}) => {
  expect((await request.get("/api/webhooks/smileid")).status()).toBe(405);
});
test("mock-complete endpoint is absent in production builds", async ({
  request,
}) => {
  test.skip(process.env.E2E_DEV_UI === "1", "Production boundary test");
  expect(
    (await request.post("/api/dev/kyc-mock-complete", { data: {} })).status(),
  ).toBe(process.env.E2E_DEMO_MODE === "1" ? 403 : 404);
});
test("authenticated development capture reproduces every mock outcome", async ({
  context,
  db,
  asUser,
  baseURL,
}) => {
  test.skip(
    process.env.E2E_DEV_UI !== "1" && process.env.E2E_DEMO_MODE !== "1",
    "Explicit demo capture only",
  );
  test.setTimeout(60000);
  const actor = await asUser("akosua"),
    ids: string[] = [];
  const pepper = process.env.HASH_PEPPER;
  if (!pepper || !baseURL)
    throw new Error("Local signing configuration required");
  try {
    for (let digit = 0; digit < 8; digit++) {
      const id = randomUUID();
      ids.push(id);
      const card = `GHA-123456780-${digit}`;
      const { error } = await db.from("kyc_verifications").insert({
        id,
        user_id: actor.id,
        provider: "mock",
        status: "initiated",
        attempt: 1,
        consent_at: new Date().toISOString(),
        masked_id_number: `GHA-*******80-${digit}`,
        id_number_hash: createHmac("sha256", pepper)
          .update(card.replaceAll("-", ""))
          .digest("hex"),
      });
      if (error) throw new Error("Mock capture fixture failed");
      const response = await context.request.post(
        "/api/dev/kyc-mock-complete",
        {
          headers: { Origin: new URL(baseURL).origin },
          data: {
            verificationId: id,
            idNumber: card,
            givenNames: "Akosua",
            lastName: "Darko",
            consent: true,
          },
        },
      );
      expect(response.status()).toBe(200);
      const { data } = await db
        .from("kyc_verifications")
        .select("status")
        .eq("id", id)
        .single();
      expect(data?.status).toBe(
        [
          "verified",
          "failed",
          "failed",
          "failed",
          "manual_review",
          "failed",
          "pending",
          "manual_review",
        ][digit],
      );
    }
  } finally {
    await db.from("notification_outbox").delete().eq("user_id", actor.id);
    await db.from("notifications").delete().eq("user_id", actor.id);
    await db.from("safety_events").delete().eq("user_id", actor.id);
    if (ids.length) {
      await db.from("scheduled_tasks").delete().in("ref_id", ids);
      await db.from("kyc_verifications").delete().in("id", ids);
    }
    for (const id of ids)
      await db
        .from("webhook_events")
        .delete()
        .like("dedupe_key", `smileid:mock_${id}:%`);
  }
});
