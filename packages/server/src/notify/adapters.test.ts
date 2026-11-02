import { expect, it, vi } from "vitest";
import {
  arkeselSms,
  assertSmsText,
  consoleSms,
  hubtelSms,
  normalizeSmsPhone,
  normalizeSmsParameter,
  resendEmail,
} from "./adapters";
const message = {
  to: "+233241234567",
  text: "Your GigWura code is 123456.",
  idempotencyKey: "unique-event",
};
it("normalizes local numbers and rejects non-Ghana numbers", () => {
  expect(normalizeSmsPhone("024 123 4567")).toBe(message.to);
  expect(normalizeSmsPhone("233241234567")).toBe(message.to);
  expect(() => normalizeSmsPhone("+12125550123")).toThrow();
});
it("counts GSM extended characters and rejects extra segments", () => {
  assertSmsText("A".repeat(160));
  expect(() => assertSmsText("^".repeat(81))).toThrow();
  expect(() => assertSmsText("Hello 👋")).toThrow();
});
it("console SMS contains neither OTP nor contact data", async () => {
  const lines: string[] = [];
  await consoleSms((line) => lines.push(line)).send(message);
  expect(lines.join()).not.toContain("123456");
  expect(lines.join()).not.toContain(message.to);
});
it("sends Resend HTML and a stable idempotency key", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ id: "mail-1" }));
  await resendEmail({
    apiKey: "test",
    from: "test@example.test",
    fetch: fetcher,
  }).send({
    ...message,
    to: "receiver@example.test",
    subject: "Test",
    html: "<p>Test</p>",
  });
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url).toBe("https://api.resend.com/emails");
  expect(options?.headers).toMatchObject({ "Idempotency-Key": "unique-event" });
  expect(JSON.parse(options?.body as string)).toMatchObject({
    html: "<p>Test</p>",
  });
});
it("uses Arkesel API-key authentication and its accepted response", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      status: "success",
      data: [{ recipient: "233241234567", id: "sms-1" }],
    }),
  );
  const adapter = arkeselSms({
    apiKey: "test",
    senderId: "GigWura",
    fetch: fetcher,
  });
  await adapter.send(message);
  expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({
    "api-key": "test",
  });
  expect(JSON.parse(fetcher.mock.calls[0]?.[1]?.body as string)).toMatchObject({
    recipients: ["+233241234567"],
    sender: "GigWura",
  });
  fetcher.mockResolvedValue(Response.json({ status: "error" }));
  await expect(adapter.send(message)).rejects.toThrow();
});
it("uses Hubtel Basic authentication and rejects HTTP/logical errors", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      responseCode: "0000",
      data: { messageId: "sms-1", status: "accepted" },
    }),
  );
  const adapter = hubtelSms({
    clientId: "id",
    clientSecret: "secret",
    senderId: "GigWura",
    fetch: fetcher,
  });
  await adapter.send(message);
  expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({
    Authorization: `Basic ${Buffer.from("id:secret").toString("base64")}`,
  });
  fetcher.mockResolvedValue(
    new Response("secret private phone", { status: 503 }),
  );
  await expect(adapter.send(message)).rejects.toThrow(
    "Notification provider HTTP 503",
  );
});

it("normalizes SMS parameters against the exact GSM alphabet and septet budget", () => {
  expect(normalizeSmsParameter("`café` 👋")).toBe("'cafe'  ");
  expect(normalizeSmsParameter("^".repeat(20))).toHaveLength(12);
  for (let code = 0; code < 256; code++) {
    const value = normalizeSmsParameter(String.fromCodePoint(code));
    if (value) expect(() => assertSmsText(value)).not.toThrow();
  }
});
