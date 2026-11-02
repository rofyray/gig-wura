"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, Dialog, Input, Textarea } from "../../../ui/primitives";
import { formatGHS, fromPesewas, toPesewas } from "@gigwura/shared/money";
export function AmountCell({ amount }: { amount: number }) {
  return <span className="gw-money">{formatGHS(amount)}</span>;
}
/** Reconciliation differences may be negative; persisted payment amounts may not. */
export function SignedAmountCell({ amount }: { amount: number }) {
  return (
    <span className="gw-money">
      {amount < 0 ? "−" : ""}
      {formatGHS(Math.abs(amount))}
    </span>
  );
}
export function slaState(dueAt: Date, now: Date) {
  return dueAt <= now
    ? "overdue"
    : dueAt.getTime() - now.getTime() <= 3600000
      ? "soon"
      : "onTime";
}
export function SlaBadge({ dueAt, now }: { dueAt: string; now: string }) {
  const t = useTranslations("admin.primitives");
  const state = slaState(new Date(dueAt), new Date(now));
  return (
    <time className="admin-sla" data-state={state} dateTime={dueAt}>
      {t(state)}
    </time>
  );
}
export function DetailDrawer({
  title,
  children,
  isOpen,
  onOpenChange,
}: {
  title: string;
  children: ReactNode;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("admin.primitives");
  return (
    <Dialog
      sheet
      title={title}
      closeLabel={t("close")}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      {children}
    </Dialog>
  );
}
export function ReasonDialog({
  title,
  codes,
  isOpen,
  onOpenChange,
  onConfirm,
}: {
  title: string;
  codes: readonly { value: string; label: string }[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (input: { reason: string; code: string }) => Promise<void>;
}) {
  const t = useTranslations("admin.primitives");
  const [reason, setReason] = useState("");
  const [code, setCode] = useState(codes[0]?.value ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={title}
      closeLabel={t("close")}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
    >
      <form
        className="admin-stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (reason.trim().length < 10) return;
          setBusy(true);
          void onConfirm({ reason: reason.trim(), code }).finally(() =>
            setBusy(false),
          );
        }}
      >
        <label>
          {t("reasonCode")}
          <select value={code} onChange={(e) => setCode(e.target.value)}>
            {codes.map((c) => (
              <option value={c.value} key={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <Textarea
          label={t("reason")}
          value={reason}
          onChange={setReason}
          minLength={10}
          maxLength={2000}
          isRequired
        />
        <Button type="submit" isDisabled={busy || reason.trim().length < 10}>
          {t("confirm")}
        </Button>
      </form>
    </Dialog>
  );
}
export function moneyConfirmationMatches(amount: number, typed: string) {
  if (amount <= 100000) return true;
  try {
    return toPesewas(typed) === amount;
  } catch {
    return false;
  }
}
export function ConfirmMoneyAction({
  amount,
  onConfirm,
  children,
}: {
  amount: number;
  onConfirm: (typed: string) => Promise<void>;
  children?: ReactNode;
}) {
  const t = useTranslations("admin.primitives");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="admin-stack">
      <AmountCell amount={amount} />
      {children}
      {amount > 100000 && (
        <Input
          label={t("typeAmount", { amount: fromPesewas(amount) })}
          value={typed}
          onChange={setTyped}
        />
      )}
      <Button
        tone="money"
        isDisabled={busy || !moneyConfirmationMatches(amount, typed)}
        onPress={() => {
          setBusy(true);
          void onConfirm(typed).finally(() => setBusy(false));
        }}
      >
        {t("confirm")}
      </Button>
    </div>
  );
}
export function DataTable<T>({
  rows,
  columns,
  caption,
  page,
  hasNext,
  query,
  pathname,
}: {
  rows: T[];
  columns: {
    key: string;
    label: string;
    render: (row: T) => ReactNode;
    sortable?: boolean;
  }[];
  caption: string;
  page: number;
  hasNext: boolean;
  query: Record<string, string>;
  pathname: string;
}) {
  const t = useTranslations("admin.primitives");
  function href(patch: Record<string, string>) {
    return `${pathname}?${new URLSearchParams({ ...query, ...patch })}`;
  }
  return (
    <div className="gw-table-scroll admin-table">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                scope="col"
                key={c.key}
                aria-sort={
                  query.sort === c.key
                    ? query.direction === "desc"
                      ? "descending"
                      : "ascending"
                    : undefined
                }
              >
                {c.sortable ? (
                  <Link
                    href={href({
                      sort: c.key,
                      direction:
                        query.sort === c.key && query.direction !== "desc"
                          ? "desc"
                          : "asc",
                      page: "1",
                    })}
                  >
                    {c.label}
                  </Link>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.key}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-tools">
        {page > 1 && (
          <Link href={href({ page: String(page - 1) })}>{t("previous")}</Link>
        )}
        <span>{t("page", { page })}</span>
        {hasNext && (
          <Link href={href({ page: String(page + 1) })}>{t("next")}</Link>
        )}
      </div>
    </div>
  );
}
