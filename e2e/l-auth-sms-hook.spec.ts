import { createHmac, randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
// Signed hook payloads contain OTPs: never persist browser traces, screenshots or video.
test.use({ trace: "off", screenshot: "off", video: "off" });
const secret = process.env.SEND_SMS_HOOK_SECRET;
test.skip(
  !secret,
  "The local hook signing secret must be configured for this integration journey",
);
test("HTTP SMS hook rejects invalid signatures, delivers three OTPs and refuses the fourth", async ({
  request,
}) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
    throw new Error("Local SMS test only");
  const admin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const phone = `+23324${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const raw = JSON.stringify({
    user: { id: randomUUID(), phone },
    sms: { otp: "123456" },
  });
  expect(
    (await request.post("/api/hooks/send-sms", { data: raw })).status(),
  ).toBe(401);
  const hashPepper = process.env.HASH_PEPPER!;
  const toHash = createHmac("sha256", hashPepper).update(phone).digest("hex");
  try {
    for (let i = 0; i < 4; i++) {
      const id = randomUUID(),
        timestamp = String(Math.floor(Date.now() / 1000));
      const signature = createHmac(
        "sha256",
        Buffer.from(secret!.replace(/^v1,whsec_/, ""), "base64"),
      )
        .update(`${id}.${timestamp}.${raw}`)
        .digest("base64");
      const response = await request.post("/api/hooks/send-sms", {
        data: raw,
        headers: {
          "webhook-id": id,
          "webhook-timestamp": timestamp,
          "webhook-signature": `v1,${signature}`,
        },
      });
      expect(response.status()).toBe(i < 3 ? 200 : 429);
    }
    const logs = await admin
      .from("sms_log")
      .select("status")
      .eq("to_hash", toHash);
    expect(logs.error).toBeNull();
    expect(logs.data).toHaveLength(3);
    expect(logs.data?.every((row) => row.status === "sent")).toBe(true);
  } finally {
    await admin.from("sms_log").delete().eq("to_hash", toHash);
    await admin.from("rate_limits").delete().like("key", `otp:${toHash}:%`);
  }
});
