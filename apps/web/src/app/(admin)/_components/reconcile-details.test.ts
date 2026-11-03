import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import catalogue from "../../../../messages/en-GH.json";
import { ReconcileDetails } from "./reconcile-details";
import { safeReconcileMismatches } from "./reconcile-data";
it("shows actionable references without treating provider values as HTML or links", () => {
  const rows = safeReconcileMismatches([
    { kind: "missing_fund", reference: "gw-ms-test-1" },
    { kind: "account_posting_mismatch", id: "<script>alert(1)</script>" },
    { kind: "unexpected_provider_data", reference: "javascript:alert(1)" },
    null,
  ]);
  const html = renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "en-GH",
      messages: catalogue,
      children: createElement(ReconcileDetails, { rows, total: 3 }),
    }),
  );
  expect(html).toContain("/admin/contracts?query=gw-ms-test-1");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).not.toContain('href="javascript:');
  expect(html).not.toContain("unexpected_provider_data");
});
it("bounds long provider rows and keeps only the safe display fields", () => {
  const rows = safeReconcileMismatches(
    Array.from({ length: 105 }, () => ({
      kind: "missing_fund",
      reference: "x".repeat(500),
      secret: "not for display",
    })),
  );
  expect(rows).toHaveLength(100);
  expect(rows[0]!.reference).toHaveLength(120);
  expect(rows[0]).not.toHaveProperty("secret");
});
