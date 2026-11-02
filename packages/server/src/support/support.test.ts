import { afterEach, expect, it, vi } from "vitest";
import { supportWhatsAppHref, type SupportTranslator } from "./index";
const id = "550e8400-e29b-41d4-a716-446655440000";
const translate: SupportTranslator = (key, params) =>
  key === "support.whatsappPrefill"
    ? "Hi GigWura, I need help."
    : `Reference: ${params!.reference}`;
const options = { number: "+233240000001", translate };
afterEach(() => vi.unstubAllEnvs());
it("uses the configured number and encoded copy with only a contract reference", () => {
  vi.stubEnv("SUPPORT_WHATSAPP_NUMBER", options.number);
  const url = new URL(
    supportWhatsAppHref(
      { contractId: id, ...{ email: "private@example.test", name: "Private" } },
      { translate },
    )!,
  );
  expect(url.origin + url.pathname).toBe("https://wa.me/233240000001");
  expect(url.searchParams.get("text")).toBe(
    `Hi GigWura, I need help. Reference: ${id}`,
  );
  expect(url.href).not.toContain("private");
});
it.each([id, `gw-ms-${id}-1`, `gw-po-${id}`, "GW-2026-000001"])(
  "allows an issued reference %s",
  (reference) => {
    expect(
      new URL(supportWhatsAppHref({ reference }, options)!).searchParams.get(
        "text",
      ),
    ).toContain(reference);
  },
);
it.each([
  "",
  "+0233240000001",
  "0240000001",
  "23324&text=private",
  "233 240000001",
  "https://attacker.test",
  "1234567890123456",
])("rejects invalid number %s", (number) => {
  expect(supportWhatsAppHref({}, { ...options, number })).toBeNull();
});
it("has no invented number when configuration is absent", () => {
  vi.stubEnv("SUPPORT_WHATSAPP_NUMBER", "");
  expect(supportWhatsAppHref({}, { translate })).toBeNull();
});
it.each([
  "Alice",
  "private@example.test",
  "+233240000001",
  "Please call me",
  `${id}\nPrivate`,
  `gw-ms-${id}-0`,
  "GW-2026-Name",
  "x&text=private",
])("omits unsafe context %s", (reference) => {
  expect(
    new URL(
      supportWhatsAppHref({ reference, contractId: reference }, options)!,
    ).searchParams.get("text"),
  ).toBe("Hi GigWura, I need help.");
});
