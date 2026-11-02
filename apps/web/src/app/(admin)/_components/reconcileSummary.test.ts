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
