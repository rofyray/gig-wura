export type MessageRow = {
  id: string;
  senderId: string | null;
  body: string | null;
  masked: boolean;
  attachments: unknown;
  system: unknown;
  createdAt: Date | string;
};
/** Realtime supplies only its latest window; keep every row already seen here. */
export function mergeMessages(
  ...groups: readonly MessageRow[][]
): MessageRow[] {
  return [
    ...new Map(
      groups.flatMap((rows) => rows.map((row) => [row.id, row] as const)),
    ).values(),
  ].sort(
    (a, b) =>
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
      a.id.localeCompare(b.id),
  );
}
