import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { toPesewas } from "@gigwura/shared/money";
import { categories } from "@gigwura/shared/categories";
import {
  Stamp,
  CategoryBand,
  MilestoneBar,
  MoneyCard,
  type CategoryId,
} from "./index";
describe("signature accessibility contracts", () => {
  it("provides the full accessible money status alongside the stamp", () => {
    const html = renderToStaticMarkup(
      createElement(Stamp, {
        label: "PAID",
        ariaLabel: "Payment status: paid",
        tone: "green",
      }),
    );
    expect(html).toContain('aria-label="Payment status: paid"');
    expect(html).toContain('role="img"');
    expect(html).toContain('data-stamp="green"');
  });
  it.each(Object.keys(categories) as CategoryId[])(
    "gets %s band colour only from the category map",
    (categoryId) => {
      const html = renderToStaticMarkup(
        createElement(CategoryBand, { categoryId }),
      );
      expect(html).toContain(
        `background-color:${categories[categoryId].colour}`,
      );
      expect(html).toContain('aria-hidden="true"');
    },
  );
  it("keeps a text summary and only the last six retainer cycles", () => {
    const html = renderToStaticMarkup(
      createElement(MilestoneBar, {
        states: Array.from({ length: 8 }, () => "released" as const),
        summary: "8 paid",
        retainer: true,
      }),
    );
    expect(html.match(/data-state=/g)).toHaveLength(6);
    expect(html).toContain("8 paid");
    expect(html).toContain('aria-hidden="true"');
  });
  it("renders meaningful zero and announces a pending card", () => {
    const html = renderToStaticMarkup(
      createElement(MoneyCard, {
        label: "Confirming",
        amount: toPesewas("0"),
        confirming: true,
      }),
    );
    expect(html).toContain("GH₵ 0.00");
    expect(html).toContain('aria-busy="true"');
  });
});
