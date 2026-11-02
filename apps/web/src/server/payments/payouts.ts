"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { withVerifiedAuth } from "../auth/session";
import { configurePayments } from "./configure";
import { createPayoutsInTx } from "@gigwura/server/payouts/service";
import {
  addPayoutMethodInTx,
  changePayoutMethod,
  confirmedPayoutMethodSchema,
} from "@gigwura/server/payouts/methods";
const stepUp = { stepUpToken: z.string().min(1).max(128).optional() };
configurePayments();
export const withdrawAction = action(
  z.strictObject(stepUp),
  (input, { tx, user }) =>
    withVerifiedAuth(
      () => createPayoutsInTx(tx, user.id, "manual"),
      input.stepUpToken,
    ),
  {
    suspendedAccess: "reviewed_withdrawal",
    rateLimit: { key: "withdrawal", capacity: 3, refillPerSecond: 1 / 60 },
  },
);
export const addPayoutMethodAction = action(
  z.discriminatedUnion("type", [
    confirmedPayoutMethodSchema.options[0].extend(stepUp),
    confirmedPayoutMethodSchema.options[1].extend(stepUp),
  ]),
  (input, { tx, user }) => {
    const { stepUpToken, ...method } = input;
    return withVerifiedAuth(
      () => addPayoutMethodInTx(tx, user.id, method),
      stepUpToken,
    );
  },
  { rateLimit: { key: "payout-method", capacity: 3, refillPerSecond: 1 / 60 } },
);
export const changePayoutMethodAction = action(
  z
    .object({
      methodId: z.uuid(),
      operation: z.enum(["default", "remove"]),
      ...stepUp,
    })
    .strict(),
  (input, { tx, user }) =>
    withVerifiedAuth(
      () => changePayoutMethod(tx, user.id, input.methodId, input.operation),
      input.stepUpToken,
    ),
);

export const previewPayoutAccountAction = action(
  z
    .object({
      type: z.enum(["mobile_money", "bank"]),
      bankCode: z.string().min(1).max(10),
      accountNumber: z.string().min(6).max(20),
    })
    .strict(),
  async (input) => {
    const { previewAccountName } =
      await import("@gigwura/server/payouts/methods");
    const { normalizePhone } = await import("@gigwura/server/auth/phone");
    const accountNumber =
      input.type === "mobile_money"
        ? normalizePhone(input.accountNumber)
        : input.accountNumber;
    return {
      ...(await previewAccountName({ ...input, accountNumber })),
      accountNumber,
    };
  },
  {
    rateLimit: { key: "payout-preview", capacity: 5, refillPerSecond: 1 / 60 },
  },
);
