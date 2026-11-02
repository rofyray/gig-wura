"use server";
import { z } from "zod";
import { serviceAction } from "@/lib/action";
import { reportInputSchema } from "@gigwura/shared/schemas/trust";
import {
  createReport,
  blockUser,
  unblockUser,
} from "@gigwura/server/trust/index";
export const createReportAction = serviceAction(
  reportInputSchema,
  (input, { user }) => createReport(user.id, input),
);
export const blockUserAction = serviceAction(
  z.strictObject({ userId: z.uuid() }),
  (input, { user }) => blockUser(user.id, input.userId),
);
export const unblockUserAction = serviceAction(
  z.strictObject({ userId: z.uuid() }),
  (input, { user }) => unblockUser(user.id, input.userId),
);
