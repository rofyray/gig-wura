"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { startFundingInTx } from "@gigwura/server/securepay/funding";
export const fundMilestoneAction = action(
  z.object({ milestoneId: z.uuid() }).strict(),
  (input, { tx, user }) => startFundingInTx(tx, user.id, input.milestoneId),
  { rateLimit: { key: "funding", capacity: 5, refillPerSecond: 1 / 60 } },
);

export const cancelFundingAction = action(
  z.object({ reference: z.string().min(1).max(100) }).strict(),
  async (input, { tx, user }) => {
    const { cancelFundingAttemptInTx } =
      await import("@gigwura/server/securepay/funding");
    await cancelFundingAttemptInTx(tx, user.id, input.reference);
  },
);
