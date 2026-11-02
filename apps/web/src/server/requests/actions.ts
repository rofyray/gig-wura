"use server";
import { z } from "zod";
import { serviceAction } from "@/lib/action";
import {
  contractRequestSchema,
  createContractRequest,
  respondToRequest,
  escalateRequest,
} from "@gigwura/server/requests/index";
export const createRequestAction = serviceAction(
  contractRequestSchema,
  (input, { user }) => createContractRequest(user.id, input),
);
export const respondRequestAction = serviceAction(
  z.strictObject({
    requestId: z.uuid(),
    action: z.enum(["accept", "decline", "withdraw"]),
    note: z.string().trim().min(20).max(1000).optional(),
  }),
  (input, { user }) =>
    respondToRequest(user.id, input.requestId, {
      action: input.action,
      ...(input.note ? { note: input.note } : {}),
    }),
);
export const escalateRequestAction = serviceAction(
  z.strictObject({ requestId: z.uuid() }),
  (input, { user }) => escalateRequest(user.id, input.requestId),
);
