import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { expect, it } from "vitest";
import messages from "../../../messages/en-GH.json";
import { FeeBreakdown } from "./FeeBreakdown";
function render(variant: "checkout" | "freelancer" | "compact") {
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: "en-GH",
      messages,
      timeZone: "Africa/Accra",
      children: createElement(FeeBreakdown, {
        variant,
        amountPesewas: 150000,
        processingFeeBps: 195,
        platformFeeBps: 1000,
        title: "First milestone",
        firstName: "Efua",
        autoApproveDays: 5,
      }),
    }),
  );
}
it("shows the frozen Ghana fee example without rounding through floating point", () => {
  const checkout = render("checkout");
  expect(checkout).toContain("GH₵ 1,500.00");
  expect(checkout).toContain("GH₵ 29.25");
  expect(checkout).toContain("GH₵ 1,529.25");
  const freelancer = render("freelancer");
  expect(freelancer).toContain("−GH₵ 150.00");
  expect(freelancer).toContain("GH₵ 1,350.00");
  expect(freelancer).toContain("GigWura fee (10%)");
  expect(render("compact")).toContain("GH₵ 1,529.25");
});
