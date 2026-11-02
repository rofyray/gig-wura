"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { createPayoutsInTx } from "@gigwura/server/payouts/service";
import {
  addPayoutMethodInTx,
  changePayoutMethod,
  confirmedPayoutMethodSchema,
} from "@gigwura/server/payouts/methods";
export const withdrawAction = action(
  z.object({}).strict(),
  (_, { tx, user }) => createPayoutsInTx(tx, user.id, "manual"),
  { rateLimit: { key: "withdrawal", capacity: 3, refillPerSecond: 1 / 60 } },
);
export const addPayoutMethodAction = action(
  confirmedPayoutMethodSchema,
  (input, { tx, user }) => addPayoutMethodInTx(tx, user.id, input),
  { rateLimit: { key: "payout-method", capacity: 3, refillPerSecond: 1 / 60 } },
);
export const changePayoutMethodAction = action(
  z
    .object({ methodId: z.uuid(), operation: z.enum(["default", "remove"]) })
    .strict(),
  (input, { tx, user }) =>
    changePayoutMethod(tx, user.id, input.methodId, input.operation),
);
