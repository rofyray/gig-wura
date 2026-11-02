import { expect, it } from "vitest";
import { filtersFromParams, searchInputSchema } from "./input";
it("converts shareable cedi price inputs to integer pesewas only at the URL boundary", () => {
  expect(
    filtersFromParams({
      minPrice: "100.25",
      maxPrice: "500",
      available: "true",
    }),
  ).toMatchObject({
    minPrice: 10025,
    maxPrice: 50000,
    available: true,
    page: 1,
  });
  expect(searchInputSchema.parse({ minPrice: 10025 })).toMatchObject({
    minPrice: 10025,
  });
  expect(() => filtersFromParams({ minPrice: "100.001" })).toThrow();
  expect(() =>
    filtersFromParams({ minPrice: "100", maxPrice: "99" }),
  ).toThrow();
  expect(() => filtersFromParams({ page: "0" })).toThrow();
});
