export type ReconcileMismatch = {
  kind: string;
  reference?: string;
  id?: string;
};
export const knownKinds = new Set([
  "missing_fund",
  "missing_payout_success",
  "unbalanced_journal",
  "negative_liability",
  "milestone_hold_mismatch",
  "account_posting_mismatch",
]);
export function safeReconcileMismatches(raw: unknown): ReconcileMismatch[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 100).flatMap((rawItem: unknown) => {
    if (!rawItem || typeof rawItem !== "object") return [];
    const item = rawItem as Record<string, unknown>;
    if (!item || typeof item !== "object" || typeof item.kind !== "string")
      return [];
    return [
      {
        kind: knownKinds.has(item.kind) ? item.kind : "unknown",
        ...(typeof item.reference === "string"
          ? { reference: item.reference.slice(0, 120) }
          : {}),
        ...(typeof item.id === "string" ? { id: item.id.slice(0, 120) } : {}),
      },
    ];
  });
}
