import { methodData } from "@/server/payments/queries";
import {
  addPayoutMethodAction,
  changePayoutMethodAction,
  previewPayoutAccountAction,
} from "@/server/payments/payouts";
import { requestStepUp, verifyStepUp } from "@/server/auth/actions";
import { PayoutMethods } from "@/components/securepay/PayoutMethods";
export default async function MethodsPage() {
  return (
    <PayoutMethods
      data={await methodData()}
      add={addPayoutMethodAction}
      change={changePayoutMethodAction}
      preview={previewPayoutAccountAction}
      auth={{ requestStepUp, verifyStepUp }}
    />
  );
}
