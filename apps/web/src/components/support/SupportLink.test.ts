import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator } from "next-intl";
import catalogue from "../../../messages/en-GH.json";
import { SupportLink } from "./SupportLink";
vi.mock("../../lib/i18n", () => ({
  getT: () =>
    Promise.resolve(createTranslator({ locale: "en-GH", messages: catalogue })),
}));
afterEach(() => vi.unstubAllEnvs());
it("server renders a labelled WhatsApp link with reference copy", async () => {
  vi.stubEnv("SUPPORT_WHATSAPP_NUMBER", "+233240000001");
  const id = "550e8400-e29b-41d4-a716-446655440000";
  const html = renderToStaticMarkup(
    await SupportLink({ context: { contractId: id } }),
  );
  expect(html).toContain("https://wa.me/233240000001?text=Hi%20GigWura");
  expect(html).toContain(`Reference%3A%20${id}`);
  expect(html).toContain('rel="noopener noreferrer"');
  expect(html).toContain("Get help on WhatsApp");
});
it("server renders the help fallback when support is not configured", async () => {
  vi.stubEnv("SUPPORT_WHATSAPP_NUMBER", "");
  const html = renderToStaticMarkup(await SupportLink({}));
  expect(html).toBe('<a href="/help">Help</a>');
  expect(html).not.toContain("wa.me");
});
