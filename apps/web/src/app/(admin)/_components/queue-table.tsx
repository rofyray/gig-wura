"use client";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { DataTable, SlaBadge, AmountCell } from "./primitives";
type Row = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  dueAt: string | null;
  amount: number | null;
};
export function QueueTable({
  rows,
  pathname,
  query,
  page,
  now,
  statusGroup,
}: {
  rows: Row[];
  pathname: string;
  query: Record<string, string>;
  page: number;
  now: string;
  statusGroup: string;
}) {
  const t = useTranslations(),
    f = useFormatter();
  const label = (key: string) => t(`admin.operations.${key}`);
  return (
    <>
      {!rows.length && (
        <p className="admin-empty" role="status">
          {label("empty")}
        </p>
      )}
      <DataTable
        rows={rows.slice(0, 25)}
        page={page}
        hasNext={rows.length > 25}
        pathname={pathname}
        query={query}
        caption={label("title")}
        columns={[
          {
            key: "title",
            label: label("item"),
            render: (row) => (
              <Link
                href={`${pathname}?${new URLSearchParams({ ...query, id: row.id })}`}
              >
                {row.title}
              </Link>
            ),
          },
          {
            key: "status",
            label: label("status"),
            render: (row) =>
              t.has(`status.${statusGroup}.${row.status}`)
                ? t(`status.${statusGroup}.${row.status}`)
                : t.has(`admin.operations.${row.status}`)
                  ? label(row.status)
                  : label("pending"),
          },
          {
            key: "received",
            label: label("received"),
            render: (row) => (
              <time dateTime={row.createdAt}>
                {f.dateTime(new Date(row.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            ),
          },
          {
            key: "due",
            label: label("target"),
            render: (row) =>
              row.dueAt ? <SlaBadge dueAt={row.dueAt} now={now} /> : "—",
          },
          {
            key: "amount",
            label: label("amount"),
            render: (row) =>
              row.amount === null ? "—" : <AmountCell amount={row.amount} />,
          },
        ]}
      />
    </>
  );
}
