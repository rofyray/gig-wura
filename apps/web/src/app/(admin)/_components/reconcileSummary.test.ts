import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import catalogue from "../../../../messages/en-GH.json";
import { ReconcileSummary } from "./payment-action";
it.each([
  [-125, "−GH₵ 1.25"],
  [125, "GH₵ 1.25"],
  [null, "No data yet"],
])(
  "renders dry-run balance difference %s as currency or unknown",
  (balanceDelta, expected) => {
    const html = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: "en-GH",
        messages: catalogue,
        children: createElement(ReconcileSummary, {
          result: {
            transactions: 7,
            transfers: 3,
            mismatches: 1,
            balanceDelta,
          },
        }),
      }),
    );
    expect(html).toContain(expected);
    expect(html).toContain("<dd>7</dd>");
    expect(html).toContain("<dd>3</dd>");
  },
);

it("renders the ledger and provider balances alongside the signed difference", () => {
  const html = renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "en-GH",
      messages: catalogue,
      children: createElement(ReconcileSummary, {
        result: {
          transactions: 1,
          transfers: 0,
          mismatches: 1,
          balanceDelta: -125,
          cashBalancePesewas: 10000,
          paystackBalancePesewas: 9875,
        },
      }),
    }),
  );
  expect(html).toContain("Cash recorded in the ledger");
  expect(html).toContain("Balance reported by Paystack");
  expect(html).toContain("GH₵ 100.00");
  expect(html).toContain("GH₵ 98.75");
  expect(html).toContain("−GH₵ 1.25");
});
