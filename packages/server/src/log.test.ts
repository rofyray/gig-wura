import { it, expect } from "vitest";
import { redact, createLogger } from "./log";
it("removes ID, image, account and credential data recursively", () => {
  const output = JSON.stringify(
    redact({
      id_number: "GHA-123456789-0",
      photo_url: "https://secret.invalid/selfie",
      nested: {
        accountNumber: "0123456789",
        password: "secret",
        token: "abc",
        phone: "+233241234567",
        note: "ID GHA-123456789-0",
      },
      otp: "123456",
    }),
  );
  for (const unsafe of [
    "GHA-123456789-0",
    "secret.invalid",
    "0123456789",
    "abc",
    "123456",
    "+233241234567",
  ])
    expect(output).not.toContain(unsafe);
  expect(output).toContain("+233*****4567");
  expect(output).toContain("[REDACTED_ID]");
});
it("does not leak provider errors and handles cyclic objects", () => {
  const value: { self?: unknown } = {};
  value.self = value;
  expect(redact(value)).toEqual({ self: "[CIRCULAR]" });
  expect(redact(new Error("otp 123456"))).toEqual({
    name: "Error",
    message: "[REDACTED_ERROR]",
  });
});
it("emits structured redacted records", () => {
  const lines: string[] = [];
  createLogger("request-1", (line) => lines.push(line))("test", {
    phone: "+233241234567",
  });
  expect(JSON.parse(lines[0]!)).toMatchObject({
    requestId: "request-1",
    detail: { phone: "+233*****4567" },
  });
});
