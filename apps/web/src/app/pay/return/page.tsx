import { notFound } from "next/navigation";
import { paymentReturn } from "@/server/payments/queries";
import {
  fundMilestoneAction,
  cancelFundingAction,
} from "@/server/payments/funding";
import { PaymentReturn } from "@/components/securepay/PaymentReturn";
export default async function ReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const reference = params.ref ?? params.reference;
  if (typeof reference !== "string" || !/^[A-Za-z0-9-]{1,100}$/.test(reference))
    notFound();
  const { row, config, initialStatus } = await paymentReturn(reference);
  return (
    <PaymentReturn
      {...row}
      firstName={row.firstName ?? ""}
      initialStatus={initialStatus}
      platformFeeBps={config.platformFeeBps}
      autoApproveDays={config.timers.autoApproveDays}
      fundMilestoneAction={fundMilestoneAction}
      cancelFundingAction={cancelFundingAction}
    />
  );
}
