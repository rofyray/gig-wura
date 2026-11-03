"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmMoneyAction } from "./primitives";
export function RefundAction({
  id,
  amount,
  status,
  hasProviderId,
  banks,
  action,
}: {
  id: string;
  amount: number;
  status: string;
  hasProviderId: boolean;
  banks: { id: string; name: string }[];
  action: (
    input: unknown,
  ) => Promise<{ ok: boolean; errorKey?: string; data?: unknown }>;
}) {
  const t = useTranslations(),
    router = useRouter();
  const [reason, setReason] = useState(""),
    [accountNumber, setAccount] = useState(""),
    [bankId, setBank] = useState("");
  const [message, setMessage] = useState<string | null>(null),
    [savedStatus, setSavedStatus] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const needsDetails = status === "needs_attention" && hasProviderId;
  if (savedStatus)
    return (
      <p role="status">
        {t("admin.refund.saved", { status: t(`status.refund.${savedStatus}`) })}
      </p>
    );
  return (
    <section className="admin-review-form">
      <h3>
        {t(
          status === "failed"
            ? "admin.refund.replace"
            : needsDetails
              ? "admin.refund.retry"
              : "admin.refund.verify",
        )}
      </h3>
      <p>
        {t(
          status === "failed"
            ? "admin.refund.replaceBody"
            : needsDetails
              ? "admin.refund.detailsBody"
              : "admin.refund.verifyBody",
        )}
      </p>
      <fieldset className="admin-stack" disabled={busy}>
        {needsDetails && (
          <>
            <label className="gw-field">
              {t("admin.refund.bank")}
              <select
                className="gw-input"
                value={bankId}
                onChange={(event) => setBank(event.target.value)}
              >
                <option value="">{t("admin.refund.chooseBank")}</option>
                {banks.map((bank) => (
                  <option key={bank.id} value={bank.id}>
                    {bank.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="gw-field">
              {t("admin.refund.accountNumber")}
              <input
                className="gw-input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                value={accountNumber}
                onChange={(event) => setAccount(event.target.value)}
              />
            </label>
            {!banks.length && (
              <p role="alert">{t("admin.refund.banksUnavailable")}</p>
            )}
          </>
        )}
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
      </fieldset>
      <ConfirmMoneyAction
        amount={amount}
        onConfirm={async (confirmation) => {
          if (reason.trim().length < 10) {
            setMessage("admin.operations.reasonRequired");
            return;
          }
          if (
            needsDetails &&
            (!banks.some((bank) => bank.id === bankId) ||
              !/^\d{6,20}$/.test(accountNumber))
          ) {
            setMessage("admin.refund.invalidDetails");
            return;
          }
          setBusy(true);
          setMessage(null);
          try {
            const result = await action({
              id,
              reason: reason.trim(),
              confirmation,
              ...(needsDetails ? { details: { bankId, accountNumber } } : {}),
            });
            if (!result.ok) setMessage(result.errorKey ?? "errors.generic");
            else {
              const data = result.data as { status?: string } | undefined;
              setSavedStatus(data?.status ?? "processing");
              setAccount("");
              setBank("");
              router.refresh();
            }
          } catch {
            setMessage("errors.generic");
          } finally {
            setBusy(false);
          }
        }}
      />
      {message && <p role="alert">{t(message)}</p>}
    </section>
  );
}
