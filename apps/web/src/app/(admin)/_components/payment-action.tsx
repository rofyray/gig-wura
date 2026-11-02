"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmMoneyAction, SignedAmountCell } from "./primitives";
export function PaymentAction({
  id,
  amount,
  operation,
  action,
}: {
  id: string;
  amount: number;
  operation: "release" | "retry" | "releaseUser";
  action: (input: unknown) => Promise<{ ok: boolean; errorKey?: string }>;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [reason, setReason] = useState(""),
    [message, setMessage] = useState<string | null>(null);
  return (
    <section className="admin-review-form">
      <h3>{t(`admin.operations.${operation}`)}</h3>
      <label className="gw-field">
        {t("admin.operations.reason")}
        <textarea
          className="gw-input"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          minLength={10}
          maxLength={1000}
          required
        />
      </label>
      <ConfirmMoneyAction
        amount={amount}
        onConfirm={async (confirmation) => {
          if (reason.trim().length < 10) {
            setMessage("admin.operations.reasonRequired");
            return;
          }
          try {
            const result = await action({
              id,
              operation,
              reason,
              confirmation,
            });
            setMessage(
              result.ok
                ? "admin.operations.saved"
                : (result.errorKey ?? "errors.generic"),
            );
            if (result.ok) router.refresh();
          } catch {
            setMessage("errors.generic");
          }
        }}
      />
      {message && <p role="status">{t(message)}</p>}
    </section>
  );
}
type ReconcileResult = {
  transactions: number;
  transfers: number;
  mismatches: number;
  balanceDelta: number | null;
};
export function ReconcileSummary({ result }: { result: ReconcileResult }) {
  const t = useTranslations();
  return (
    <dl>
      {Object.entries(result).map(([key, value]) => (
        <div key={key}>
          <dt>
            {t(`admin.operations.${key === "transactions" ? "matched" : key}`)}
          </dt>
          <dd>
            {value === null ? (
              t("admin.operations.unknown")
            ) : key === "balanceDelta" ? (
              <SignedAmountCell amount={value} />
            ) : (
              value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function ReconcileAction({
  action,
}: {
  action: () => Promise<{ ok: boolean; errorKey?: string; data?: unknown }>;
}) {
  const t = useTranslations(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null),
    [result, setResult] = useState<ReconcileResult | null>(null);
  return (
    <section>
      <button
        className="gw-button"
        disabled={busy}
        onClick={() => {
          void (async () => {
            setBusy(true);
            try {
              const response = await action();
              setMessage(
                response.ok
                  ? "admin.operations.dryRunDone"
                  : (response.errorKey ?? "errors.generic"),
              );
              if (
                response.ok &&
                response.data &&
                typeof response.data === "object"
              ) {
                const value = response.data as {
                  transactions: number;
                  transfers: number;
                  mismatches: unknown[];
                  balanceDelta: number | null;
                };
                setResult({
                  transactions: value.transactions,
                  transfers: value.transfers,
                  mismatches: value.mismatches.length,
                  balanceDelta: value.balanceDelta,
                });
              }
            } catch {
              setMessage("errors.generic");
            } finally {
              setBusy(false);
            }
          })();
        }}
      >
        {t("admin.operations.dryRun")}
      </button>
      {message && <p role="status">{t(message)}</p>}
      {result && <ReconcileSummary result={result} />}
    </section>
  );
}
