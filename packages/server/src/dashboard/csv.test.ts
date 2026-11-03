import { expect, it } from "vitest";
import { earningsCsv, earningsColumns, type EarningsLabels } from "./csv";
import { periodBounds } from "./earnings";
it("exports BOM, escaped text and numeric GHS amounts without spreadsheet formulas", () => {
  const labels = Object.fromEntries(
    earningsColumns.map((key) => [key, key]),
  ) as EarningsLabels;
  const result = earningsCsv(
    [
      {
        id: "id",
        releasedAt: new Date("2026-11-02T23:59:59Z"),
        contractId: "contract",
        contractTitle: '=HYPERLINK("bad")',
        milestoneId: "milestone",
        milestoneTitle: "Adjoa’s\nfirst delivery",
        clientId: "client",
        clientName: 'Ama "Studio"',
        categoryId: null,
        gross: 150001,
        fee: 15000,
        net: 135001,
      },
    ],
    labels,
    () => "Other work",
  );
  expect(result.startsWith("\uFEFF")).toBe(true);
  expect(result).toContain('"\'=HYPERLINK(""bad"")"');
  expect(result).toContain('"Ama ""Studio"""');
  expect(result).toContain('"Adjoa’s\nfirst delivery"');
  expect(result).toContain(",GHS,1500.01,150.00,1350.01\r\n");
});
it("uses inclusive UTC calendar dates and rejects reversed or impossible periods", () => {
  const bounds = periodBounds({ from: "2024-02-29", to: "2024-02-29" });
  expect(bounds.start.toISOString()).toBe("2024-02-29T00:00:00.000Z");
  expect(bounds.end.toISOString()).toBe("2024-03-01T00:00:00.000Z");
  expect(() =>
    periodBounds({ from: "2026-02-30", to: "2026-03-01" }),
  ).toThrow();
  expect(() =>
    periodBounds({ from: "2026-11-02", to: "2026-11-01" }),
  ).toThrow();
});
