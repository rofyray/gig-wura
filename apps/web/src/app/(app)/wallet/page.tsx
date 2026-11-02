import { walletData, pageNumber } from "@/server/payments/queries";
import { withdrawAction } from "@/server/payments/payouts";
import { requestStepUp, verifyStepUp } from "@/server/auth/actions";
import { Wallet } from "@/components/securepay/Wallet";
export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = pageNumber((await searchParams).page);
  return (
    <Wallet
      data={await walletData(page)}
      page={page}
      withdraw={withdrawAction}
      auth={{ requestStepUp, verifyStepUp }}
    />
  );
}
