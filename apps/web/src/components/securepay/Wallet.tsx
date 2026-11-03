"use client";
import { SafetyNote } from "@/components/trust/SafetyNote";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import { AppShell } from "@/components/AppShell";
import { MoneyCard, Stamp } from "@/ui/signature";
import type { walletData } from "@/server/payments/queries";
import type { withdrawAction } from "@/server/payments/payouts";
import { StepUpPayment, type StepUpActions } from "./StepUpPayment";
import { payLinks, paymentDate } from "./shared";
import "./securepay.css";
export function MoneyStatus({
  status,
  kind = "payout",
}: {
  status: string;
  kind?: "payout" | "payment";
}) {
  const t = useTranslations(),
    label = t(`status.${kind}.${status}`);
  if (["queued", "initialized", "pending"].includes(status))
    return <span>{label}</span>;
  return (
    <Stamp
      label={label}
      ariaLabel={label}
      tone={
        status === "success"
          ? "green"
          : status === "processing"
            ? "ochre"
            : ["failed", "reversed"].includes(status)
              ? "red"
              : "charcoal"
      }
    />
  );
}
export function Pagination({
  page,
  more,
  path,
}: {
  page: number;
  more: boolean;
  path: string;
}) {
  const t = useTranslations(),
    join = path.includes("?") ? "&" : "?";
  return (
    <div className="pay-row">
      {page > 1 && (
        <a className="gw-button" href={`${path}${join}page=${page - 1}`}>
          {t("common.action.back")}
        </a>
      )}
      {more && (
        <a className="gw-button" href={`${path}${join}page=${page + 1}`}>
          {t("common.action.showMore")}
        </a>
      )}
    </div>
  );
}
export function Wallet({
  data,
  page,
  withdraw,
  auth,
}: {
  data: Awaited<ReturnType<typeof walletData>>;
  page: number;
  withdraw: typeof withdrawAction;
  auth: StepUpActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [message, setMessage] = useState("");
  return (
    <AppShell
      title={t(data.mode === "client" ? "payments.title" : "wallet.title")}
      mode={data.mode}
      links={payLinks}
      active="wallet"
    >
      <div className="pay-page pay-stack">
        {data.mode === "freelancer" && <SafetyNote variant="payout" />}
        <div className="pay-row">
          <a className="gw-button" href="/receipts">
            {t("receipt.list.title")}
          </a>
          {data.mode === "freelancer" && (
            <a className="gw-button" href="/wallet/payout-methods">
              {t("wallet.methods.title")}
            </a>
          )}
        </div>
        {data.mode === "client" ? (
          <>
            <div className="pay-stack">
              {data.payments.slice(0, 25).map((p) => (
                <article className="pay-card pay-stack" key={p.id}>
                  <div className="pay-row">
                    <h2>{p.title}</h2>
                    <MoneyStatus kind="payment" status={p.status} />
                  </div>
                  <strong>{formatGHS(p.totalPesewas)}</strong>
                  <time>{paymentDate(p.createdAt)}</time>
                  <a
                    href={`/pay/return?reference=${encodeURIComponent(p.reference)}`}
                  >
                    {t("payments.title")}
                  </a>
                  {p.receiptId && (
                    <a href={`/receipts/${p.receiptId}`}>
                      {t("payments.receipt")}
                    </a>
                  )}
                </article>
              ))}
            </div>
            {!data.payments.length && <p>{t("payments.empty")}</p>}
            <Pagination
              page={page}
              more={data.payments.length > 25}
              path="/wallet"
            />
          </>
        ) : (
          <>
            <MoneyCard
              hero
              label={t("wallet.available.label")}
              amount={pesewas(data.balance.available_pesewas)}
              subline={t("wallet.available.hint")}
            />
            <div className="pay-balances">
              {[
                ["wallet.inSecurePay.label", data.balance.in_securepay_pesewas],
                ["wallet.clearing.label", data.balance.clearing_pesewas],
                [
                  "wallet.paidOut.label",
                  data.balance.paid_out_lifetime_pesewas,
                ],
              ].map(([label, amount]) => (
                <section key={label} className="pay-card">
                  <h2>{t(String(label))}</h2>
                  <strong>{formatGHS(Number(amount))}</strong>
                </section>
              ))}
            </div>
            <p>
              {t("wallet.clearing.hint", {
                clearanceDays: data.config.timers.clearanceDays,
              })}
            </p>
            {data.clearing.map((item) => (
              <p key={item.id}>
                {t("wallet.nextAvailable", {
                  amount: formatGHS(item.amountPesewas),
                  date: paymentDate(item.availableAt),
                })}
              </p>
            ))}
            {data.balance.available_pesewas >
              data.config.limits.momoSinglePayoutMaxPesewas && (
              <p className="pay-notice">{t("wallet.tip.bankForLarge")}</p>
            )}
            {data.disabledReason && (
              <p id="withdraw-reason">
                {t(data.disabledReason, {
                  amount: formatGHS(data.config.limits.transferMinPesewas),
                })}
              </p>
            )}
            <StepUpPayment
              actions={auth}
              purpose="withdrawal"
              disabled={Boolean(data.disabledReason)}
              label={t("wallet.withdraw.cta", {
                amount: formatGHS(data.balance.available_pesewas),
              })}
              onVerified={async (token) => {
                try {
                  const result = await withdraw({ stepUpToken: token });
                  setMessage(
                    result.ok ? "wallet.withdraw.queued" : result.errorKey,
                  );
                  if (result.ok) router.refresh();
                } catch {
                  setMessage("errors.generic");
                }
              }}
            />
            {message && <p role="status">{t(message)}</p>}
            <h2>{t("wallet.history.label")}</h2>
            {!data.history.length && <p>{t("wallet.history.empty")}</p>}
            {data.history.slice(0, 25).map((p) => (
              <article className="pay-card pay-stack" key={p.id}>
                <div className="pay-row">
                  <strong>{formatGHS(p.amountPesewas)}</strong>
                  <MoneyStatus status={p.status} />
                </div>
                <p>{p.method}</p>
                <time>{paymentDate(p.createdAt)}</time>
                {p.status === "on_hold" && (
                  <p>{t("wallet.hold.admin_review")}</p>
                )}
                {["failed", "reversed"].includes(p.status) && (
                  <p>
                    {t("wallet.failed.body", {
                      amount: formatGHS(p.amountPesewas),
                      method: p.method,
                    })}
                  </p>
                )}
              </article>
            ))}
            <Pagination
              page={page}
              more={data.history.length > 25}
              path="/wallet"
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
