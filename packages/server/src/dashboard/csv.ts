import { fromPesewas } from "@gigwura/shared/money";
import type { EarningsRow } from "./earnings";
export const earningsColumns = [
  "date",
  "contract",
  "milestone",
  "client",
  "category",
  "currency",
  "gross",
  "fee",
  "net",
] as const;
export type EarningsLabels = Record<(typeof earningsColumns)[number], string>;
function textCell(value: string) {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function earningsCsv(
  rows: EarningsRow[],
  labels: EarningsLabels,
  categoryName: (id: string | null) => string,
) {
  return (
    "\uFEFF" +
    [
      earningsColumns.map((key) => textCell(labels[key])).join(","),
      ...rows.map((row) =>
        [
          textCell(row.releasedAt.toISOString().slice(0, 10)),
          textCell(row.contractTitle),
          textCell(row.milestoneTitle),
          textCell(row.clientName),
          textCell(categoryName(row.categoryId)),
          "GHS",
          fromPesewas(row.gross),
          fromPesewas(row.fee),
          fromPesewas(row.net),
        ].join(","),
      ),
    ].join("\r\n") +
    "\r\n"
  );
}
