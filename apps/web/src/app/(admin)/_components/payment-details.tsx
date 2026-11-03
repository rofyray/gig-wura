import { getTranslations, getFormatter } from "next-intl/server";
import { createAdminRefunds } from "@gigwura/server/admin/refunds";
import { RefundAction } from "./refund-action";
import { retryAdminRefund } from "../../../server/admin/actions";
import { createAdminPayments } from "@gigwura/server/admin/payments";
import { paymentHealth } from "@gigwura/server/admin/stats";
import { withAdmin } from "../../../server/admin/context";
import { changePayout, runReconcile } from "../../../server/admin/actions";
import { AmountCell, SignedAmountCell } from "./primitives";
import { PaymentAction, ReconcileAction } from "./payment-action";
import { ReconcileDetails } from "./reconcile-details";
import { safeReconcileMismatches } from "./reconcile-data";
export async function PayoutDetail({ id }: { id: string }) {
  const row = await withAdmin("finance", (actor) =>
      createAdminPayments().payout(actor, id),
    ),
    t = await getTranslations();
  return (
    <div className="admin-detail">
      <h2>{row.displayName}</h2>
      {row.status === "processing" && (
        <a href="/admin/payments?tab=reconcile">
          {t("admin.operations.reconcile")}
        </a>
      )}
      <p>{t(`status.payout.${row.status}`)}</p>
      <AmountCell amount={row.amountPesewas} />
      <dl>
        <dt>{t("admin.operations.reference")}</dt>
        <dd>{row.reference}</dd>
        <dt>{t("admin.operations.maskedAccount")}</dt>
        <dd>{row.maskedAccount}</dd>
        <dt>{t("admin.operations.bank")}</dt>
        <dd>{row.bankCode}</dd>
      </dl>
      {["on_hold", "failed", "reversed"].includes(row.status) && (
        <PaymentAction
          id={id}
          amount={row.amountPesewas}
          operation={row.status === "on_hold" ? "release" : "retry"}
          action={changePayout}
        />
      )}
    </div>
  );
}
export async function RefundDetail({ id }: { id: string }) {
  const row = await withAdmin("finance", (actor) =>
      createAdminRefunds().details(actor, id),
    ),
    t = await getTranslations();
  return (
    <div className="admin-detail">
      <h2>{t("admin.operations.refunds")}</h2>
      <p>{t(`status.refund.${row.status}`)}</p>
      <AmountCell amount={row.amountPesewas} />
      <dl>
        <dt>{t("admin.operations.reference")}</dt>
        <dd>{row.reference}</dd>
      </dl>
      {row.replacementId ? (
        <a href={`/admin/payments?tab=refunds&id=${row.replacementId}`}>
          {t("admin.refund.replacement")}
        </a>
      ) : ["failed", "needs_attention"].includes(row.status) ? (
        <RefundAction
          id={row.id}
          amount={row.amountPesewas}
          status={row.status}
          hasProviderId={!!row.providerId}
          banks={row.banks}
          action={retryAdminRefund}
        />
      ) : row.status !== "processed" ? (
        <p>{t("admin.refund.retryLater")}</p>
      ) : null}
    </div>
  );
}
export async function UserHolds() {
  const rows = await withAdmin("finance", (actor) =>
      createAdminPayments().holds(actor),
    ),
    t = await getTranslations();
  return (
    <div className="admin-stack">
      {rows.length ? (
        rows.map((row) => (
          <article key={row.id}>
            <h2>{row.displayName}</h2>
            <PaymentAction
              id={row.id}
              amount={Number(row.amount)}
              operation="releaseUser"
              action={changePayout}
            />
          </article>
        ))
      ) : (
        <p>{t("admin.operations.empty")}</p>
      )}
    </div>
  );
}
export async function HealthPanel({
  reconcile = false,
}: {
  reconcile?: boolean;
}) {
  const data = await withAdmin("finance", (actor) => paymentHealth(actor)),
    t = await getTranslations(),
    f = await getFormatter();
  function metricLabel(key: string) {
    const parts = key.split(".");
    if (parts[0] === "payment")
      return `${t(`admin.paymentMetrics.payment${parts[1]}`)} · ${t(`status.payment.${parts[2]}`)}`;
    if (parts[0] === "payout")
      return `${t("admin.paymentMetrics.payouts")} · ${t(`status.payout.${parts[1]}`)}`;
    return t(`admin.paymentMetrics.${key}`);
  }
  return (
    <div className="admin-stack">
      <p>{t("admin.operations.testMode")}</p>
      {data.alert && (
        <p role="alert" className="admin-health-alert">
          {t("admin.operations.healthAlert")}
        </p>
      )}
      <dl className="admin-metrics">
        {data.metrics.map((row) => (
          <div key={row.metric}>
            <dt>{metricLabel(row.metric)}</dt>
            <dd>
              {row.value === null ? (
                t("admin.operations.unknown")
              ) : row.metric === "sweeperLastRunEpoch" ? (
                f.dateTime(new Date(row.value * 1000), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })
              ) : ["cashPaystack", "suspenseUnmatched"].includes(row.metric) ? (
                <AmountCell amount={row.value} />
              ) : row.metric === "fundingSuccessRate" ? (
                t("admin.operations.percent", {
                  value: f.number(row.value * 100, {
                    maximumFractionDigits: 1,
                  }),
                })
              ) : (
                f.number(row.value, { maximumFractionDigits: 1 })
              )}
            </dd>
          </div>
        ))}
      </dl>
      {reconcile && (
        <>
          <h2>{t("admin.operations.latestReconcile")}</h2>
          {data.latest ? (
            <>
              <dl>
                <dt>{t("admin.operations.received")}</dt>
                <dd>
                  {f.dateTime(new Date(data.latest.checkedAt), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </dd>
                <dt>{t("admin.operations.mismatches")}</dt>
                <dd>{data.latest.mismatchCount}</dd>
                <dt>{t("admin.reconcileDetails.cashBalance")}</dt>
                <dd>
                  {data.latest.cashBalancePesewas === null ? (
                    t("admin.operations.unknown")
                  ) : (
                    <SignedAmountCell amount={data.latest.cashBalancePesewas} />
                  )}
                </dd>
                <dt>{t("admin.reconcileDetails.providerBalance")}</dt>
                <dd>
                  {data.latest.paystackBalancePesewas === null ? (
                    t("admin.operations.unknown")
                  ) : (
                    <SignedAmountCell
                      amount={data.latest.paystackBalancePesewas}
                    />
                  )}
                </dd>
                <dt>{t("admin.operations.balanceDelta")}</dt>
                <dd>
                  {data.latest.balanceDelta === null ? (
                    t("admin.operations.unknown")
                  ) : (
                    <SignedAmountCell amount={data.latest.balanceDelta} />
                  )}
                </dd>
              </dl>
              <ReconcileDetails
                rows={safeReconcileMismatches(data.latest.mismatches)}
                total={data.latest.mismatchCount}
              />
            </>
          ) : (
            <p>{t("admin.operations.unknown")}</p>
          )}
          <ReconcileAction action={runReconcile} />
        </>
      )}
    </div>
  );
}
