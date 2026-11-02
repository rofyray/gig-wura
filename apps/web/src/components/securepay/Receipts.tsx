"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/AppShell";
import { Button, Select } from "@/ui/primitives";
import { Stamp } from "@/ui/signature";
import { formatGHS } from "@gigwura/shared/money";
import type { receiptDetail, receiptList } from "@/server/payments/queries";
import { payLinks, paymentDate } from "./shared";
import { Pagination } from "./Wallet";
import "./securepay.css";
export function ReceiptList({
  data,
  page,
}: {
  data: Awaited<ReturnType<typeof receiptList>>;
  page: number;
}) {
  const t = useTranslations(),
    router = useRouter();
  return (
    <AppShell
      title={t("receipt.list.title")}
      links={payLinks}
      mode={data.user.activeMode}
      active="wallet"
      backHref="/wallet"
    >
      <div className="pay-page pay-stack">
        <Select
          label={t("receipt.list.filter")}
          value={data.kind}
          onChange={(kind) =>
            router.push(
              `/receipts${kind === "all" ? "" : `?kind=${String(kind)}`}`,
            )
          }
          options={[
            { id: "all", label: t("common.action.viewAll") },
            ...["payment", "payout", "refund"].map((kind) => ({
              id: kind,
              label: t(`receipt.title.${kind}`),
            })),
          ]}
        />
        {!data.rows.length && <p>{t("receipt.list.empty")}</p>}
        {data.rows.slice(0, 25).map((r) => (
          <article key={r.id} className="pay-card pay-stack">
            <h2>{t(`receipt.title.${r.kind}`)}</h2>
            <a href={`/receipts/${r.id}`}>
              {t("receipt.number", { number: r.number })}
            </a>
            <strong>{formatGHS(r.totalPesewas)}</strong>
            <time>{paymentDate(r.issuedAt)}</time>
          </article>
        ))}
        <Pagination
          page={page}
          more={data.rows.length > 25}
          path={`/receipts?kind=${data.kind}`}
        />
      </div>
    </AppShell>
  );
}
export function ReceiptDetail({
  data,
}: {
  data: Awaited<ReturnType<typeof receiptDetail>>;
}) {
  const t = useTranslations(),
    r = data.receipt;
  return (
    <AppShell
      title={t(`receipt.title.${r.kind}`)}
      links={payLinks}
      mode={data.user.activeMode}
      active="wallet"
      backHref="/receipts"
      className="pay-receipt-shell"
    >
      <div className="pay-page pay-stack">
        <div className="pay-print-controls">
          <Button onPress={() => window.print()}>
            {t("receipt.download")}
          </Button>
        </div>
        <article className="pay-receipt pay-stack">
          <div className="pay-row">
            <strong>{t("nav.brand")}</strong>
            <Stamp
              label={t(
                r.kind === "refund"
                  ? "status.milestone.refunded"
                  : "status.milestone.released",
              )}
              ariaLabel={t(
                r.kind === "refund"
                  ? "status.milestone.refunded"
                  : "status.milestone.released",
              )}
              tone={r.kind === "refund" ? "charcoal" : "green"}
            />
          </div>
          <h2>{t(`receipt.title.${r.kind}`)}</h2>
          <p>{t("receipt.number", { number: r.number })}</p>
          <dl className="pay-receipt-meta">
            <div>
              <dt>{t("receipt.date")}</dt>
              <dd>{paymentDate(r.issuedAt)}</dd>
            </div>
            <div>
              <dt>
                {t(r.kind === "payment" ? "receipt.paidBy" : "receipt.paidTo")}
              </dt>
              <dd>{data.owner}</dd>
            </div>
            {r.kind === "payment" && (
              <div>
                <dt>{t("receipt.paidTo")}</dt>
                <dd>{r.counterpartyName}</dd>
              </div>
            )}
            {data.contractTitle && (
              <div>
                <dt>{t("receipt.contract")}</dt>
                <dd>{data.contractTitle}</dd>
              </div>
            )}
          </dl>
          <dl className="pay-fees">
            {data.lines.map((line, index) => (
              <div key={index}>
                <dt>
                  {t(line.labelKey, {
                    title: data.contractTitle ?? t("receipt.title.payment"),
                  })}
                </dt>
                <dd>
                  {line.amountPesewas < 0
                    ? `−${formatGHS(-line.amountPesewas)}`
                    : formatGHS(line.amountPesewas)}
                </dd>
              </div>
            ))}
            <div className="pay-total">
              <dt>{t("receipt.total")}</dt>
              <dd>{formatGHS(r.totalPesewas)}</dd>
            </div>
          </dl>
          {r.clientEntityType === "company" && <p>{t("receipt.whtNote")}</p>}
          <footer>{t("receipt.footer")}</footer>
        </article>
      </div>
    </AppShell>
  );
}
