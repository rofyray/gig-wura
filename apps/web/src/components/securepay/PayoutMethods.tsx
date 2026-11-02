"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Button, Input, Select, Pill } from "@/ui/primitives";
import { AppShell } from "@/components/AppShell";
import type { methodData } from "@/server/payments/queries";
import type {
  addPayoutMethodAction,
  changePayoutMethodAction,
  previewPayoutAccountAction,
} from "@/server/payments/payouts";
import { StepUpPayment, type StepUpActions } from "./StepUpPayment";
import { payLinks } from "./shared";
import "./securepay.css";
export function PayoutMethods({
  data,
  add,
  change,
  preview,
  auth,
}: {
  data: Awaited<ReturnType<typeof methodData>>;
  add: typeof addPayoutMethodAction;
  change: typeof changePayoutMethodAction;
  preview: typeof previewPayoutAccountAction;
  auth: StepUpActions;
}) {
  const t = useTranslations(),
    router = useRouter(),
    [type, setType] = useState<"mobile_money" | "bank">("mobile_money"),
    [bankCode, setBank] = useState("MTN"),
    [number, setNumber] = useState(""),
    [name, setName] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [operation, setOperation] = useState<{
      methodId: string;
      operation: "default" | "remove";
    } | null>(null);
  const providers = data.providers.filter((p) =>
    type === "mobile_money"
      ? ["MTN", "VOD", "ATL"].includes(p.code)
      : !["MTN", "VOD", "ATL"].includes(p.code),
  );
  const input = { type, bankCode, accountNumber: number };
  async function check() {
    setBusy(true);
    setError("");
    try {
      const result = await preview(input);
      if (result.ok) {
        setName(result.data.name);
        setNumber(result.data.accountNumber);
      } else setError(result.errorKey);
    } catch {
      setError("errors.generic");
    } finally {
      setBusy(false);
    }
  }
  async function save(token: string) {
    setError("");
    try {
      const result = operation
        ? await change({ ...operation, stepUpToken: token })
        : await add({ ...input, confirmedName: name, stepUpToken: token });
      if (!result.ok) {
        setError(result.errorKey);
        return;
      }
      setMessage(operation ? "common.label.saved" : "wallet.methods.added");
      setOperation(null);
      setName("");
      setNumber("");
      router.refresh();
    } catch {
      setError("errors.generic");
    }
  }
  return (
    <AppShell
      title={t("wallet.methods.title")}
      links={payLinks}
      mode="freelancer"
      active="wallet"
      backHref="/wallet"
    >
      <div className="pay-page pay-stack">
        {!data.methods.length && <p>{t("wallet.methods.empty")}</p>}
        {data.methods.map((method) => (
          <article className="pay-card pay-stack" key={method.id}>
            <div className="pay-row">
              <h2>
                {method.type === "mobile_money"
                  ? t(`common.network.${method.bankCode}`)
                  : t("common.payoutType.bank")}
              </h2>
              {method.isDefault && <Pill>{t("wallet.methods.default")}</Pill>}
            </div>
            <p>{method.accountName}</p>
            <strong>{method.masked}</strong>
            {method.heldForReview && <p>{t("wallet.methods.review")}</p>}
            <div className="pay-row">
              {!method.isDefault && (
                <Button
                  tone="outline"
                  isDisabled={data.suspended}
                  onPress={() =>
                    setOperation({ methodId: method.id, operation: "default" })
                  }
                >
                  {t("wallet.methods.makeDefault")}
                </Button>
              )}
              <Button
                tone="ghost"
                isDisabled={data.suspended}
                onPress={() =>
                  setOperation({ methodId: method.id, operation: "remove" })
                }
              >
                {t("common.action.remove")}
              </Button>
            </div>
          </article>
        ))}
        {data.suspended && <p>{t("wallet.hold.admin_review")}</p>}
        {operation ? (
          <section className="pay-card pay-stack">
            <h2>
              {t(
                operation.operation === "remove"
                  ? "common.action.remove"
                  : "wallet.methods.makeDefault",
              )}
            </h2>
            <p>
              {data.methods.find((m) => m.id === operation.methodId)?.masked}
            </p>
            <StepUpPayment
              actions={auth}
              purpose="payout_method"
              label={t("common.action.confirm")}
              disabled={data.suspended}
              onVerified={save}
            />
            <Button tone="ghost" onPress={() => setOperation(null)}>
              {t("common.action.cancel")}
            </Button>
          </section>
        ) : (
          <section className="pay-card pay-stack">
            <h2>{t("wallet.methods.add")}</h2>
            {data.providerError ? (
              <p role="alert">{t("errors.payment.providerDown")}</p>
            ) : name ? (
              <>
                <h3>{t("wallet.methods.confirmTitle")}</h3>
                <p>
                  {t.rich("wallet.methods.confirmBody", {
                    accountName: name,
                    b: (chunks) => <strong>{chunks}</strong>,
                  })}
                </p>
                <StepUpPayment
                  actions={auth}
                  purpose="payout_method"
                  disabled={data.suspended}
                  label={t("wallet.methods.confirmYes")}
                  onVerified={save}
                />
                <Button tone="ghost" onPress={() => setName("")}>
                  {t("wallet.methods.confirmNo")}
                </Button>
              </>
            ) : (
              <>
                <Select
                  label={t("wallet.methods.type")}
                  value={type}
                  onChange={(key) => {
                    const next = key === "bank" ? "bank" : "mobile_money";
                    setType(next);
                    setBank(next === "mobile_money" ? "MTN" : "");
                    setNumber("");
                    setName("");
                  }}
                  options={[
                    {
                      id: "mobile_money",
                      label: t("common.payoutType.mobile_money"),
                    },
                    { id: "bank", label: t("common.payoutType.bank") },
                  ]}
                />
                <Select
                  label={t(
                    type === "mobile_money"
                      ? "wallet.methods.network"
                      : "wallet.methods.bank",
                  )}
                  value={bankCode}
                  onChange={(key) => setBank(String(key))}
                  options={providers.map((p) => ({
                    id: p.code,
                    label:
                      type === "mobile_money"
                        ? t(`common.network.${p.code}`)
                        : p.name,
                  }))}
                />
                <Input
                  label={t(
                    type === "mobile_money"
                      ? "wallet.methods.number"
                      : "wallet.methods.accountNumber",
                  )}
                  value={number}
                  onChange={setNumber}
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Button
                  isDisabled={
                    busy || data.suspended || !bankCode || number.length < 6
                  }
                  onPress={() => void check()}
                >
                  {t(busy ? "wallet.methods.checking" : "wallet.methods.check")}
                </Button>
              </>
            )}
          </section>
        )}
        {error && <p role="alert">{t(error)}</p>}
        {message && <p role="status">{t(message)}</p>}
      </div>
    </AppShell>
  );
}
