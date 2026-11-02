"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/ui/primitives";
import { CheckoutSheet } from "./CheckoutSheet";
import { PaymentState, confirmedState } from "./PaymentState";
import type { CheckoutState, FundingStatus } from "./checkout-controller";
import type { CheckoutActions } from "./usePaystackCheckout";
import { payLinks } from "./shared";
import "./securepay.css";
type Props = CheckoutActions & {
  reference: string;
  milestoneId: string;
  contractId: string;
  initialStatus: FundingStatus;
  amountPesewas: number;
  processingFeeBps: number;
  platformFeeBps: number;
  autoApproveDays: number;
  title: string;
  firstName: string;
};
export function PaymentReturn(props: Props) {
  const t = useTranslations(),
    [state, setState] = useState<CheckoutState | "review">(() =>
      confirmedState(props.initialStatus),
    ),
    [open, setOpen] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    if (confirmedState(props.initialStatus) !== "confirming") return;
    let active = true,
      busy = false;
    const poll = async () => {
      if (busy) return;
      busy = true;
      try {
        const res = await fetch(
          `/api/securepay/status/${encodeURIComponent(props.reference)}`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error();
        const status = (await res.json()) as FundingStatus;
        if (active) {
          setError(false);
          const next = confirmedState(status);
          if (next !== "confirming") setState(next);
        }
      } catch {
        if (active) setError(true);
      } finally {
        busy = false;
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 3000),
      slow = setTimeout(() => {
        if (active)
          setState((previous) =>
            previous === "confirming" ? "still_confirming" : previous,
          );
      }, 180000);
    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(slow);
    };
  }, [props.reference, props.initialStatus]);
  return (
    <AppShell
      title={t("securepay.pay.title")}
      links={payLinks}
      active="contracts"
    >
      <div className="pay-page pay-stack">
        <PaymentState
          state={state}
          amountPesewas={props.amountPesewas}
          firstName={props.firstName}
        />
        {error && <p role="alert">{t("securepay.unavailable")}</p>}
        {state === "failed" && (
          <Button onPress={() => setOpen(true)}>
            {t("common.action.tryAgain")}
          </Button>
        )}
        <a className="gw-button" href={`/workroom/${props.contractId}`}>
          {t("common.action.continue")}
        </a>
        <a href="/wallet">{t("payments.title")}</a>
        <CheckoutSheet {...props} isOpen={open} onOpenChange={setOpen} />
      </div>
    </AppShell>
  );
}
