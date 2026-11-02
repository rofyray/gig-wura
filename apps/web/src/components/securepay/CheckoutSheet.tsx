"use client";
import { useTranslations } from "next-intl";
import { fundingBreakdown } from "@gigwura/shared/fees";
import { formatGHS } from "@gigwura/shared/money";
import { Button, Sheet } from "@/ui/primitives";
import { FeeBreakdown, type FeeBreakdownProps } from "./FeeBreakdown";
import { PaymentState } from "./PaymentState";
import {
  usePaystackCheckout,
  type CheckoutActions,
} from "./usePaystackCheckout";
export type CheckoutSheetProps = FeeBreakdownProps &
  CheckoutActions & {
    milestoneId: string;
    contractId: string;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
  };
/** Keep mounted when the sheet closes so pending confirmation continues. */
export function CheckoutSheet({
  milestoneId,
  contractId,
  isOpen,
  onOpenChange,
  ...props
}: CheckoutSheetProps) {
  const t = useTranslations(),
    checkout = usePaystackCheckout(props);
  const total = fundingBreakdown(
    props.amountPesewas,
    props.processingFeeBps,
  ).totalCharged;
  const canPay = ["idle", "failed", "cancelled"].includes(checkout.state);
  return (
    <Sheet
      title={t("securepay.pay.title")}
      closeLabel={t("common.action.close")}
      isOpen={isOpen && checkout.state !== "in_popup"}
      onOpenChange={onOpenChange}
    >
      <div className="pay-stack">
        {checkout.state !== "idle" && (
          <PaymentState
            state={checkout.state}
            amountPesewas={props.amountPesewas}
            firstName={props.firstName}
          />
        )}
        {canPay && (
          <>
            <FeeBreakdown {...props} />
            <p className="pay-notice">
              {t.rich("services.checkout.refundNote", {
                link: (chunks) => <a href="/legal/refunds">{chunks}</a>,
              })}
            </p>
            <p>{t("securepay.momoPinWarning")}</p>
            <Button
              tone="money"
              onPress={() => void checkout.start(milestoneId)}
            >
              {t(
                checkout.state === "idle"
                  ? "securepay.pay.cta"
                  : "common.action.tryAgain",
                { amount: formatGHS(total) },
              )}
            </Button>
          </>
        )}
        {checkout.state === "funded" && (
          <a className="gw-button" href={`/workroom/${contractId}`}>
            {t("common.action.continue")}
          </a>
        )}
      </div>
    </Sheet>
  );
}
