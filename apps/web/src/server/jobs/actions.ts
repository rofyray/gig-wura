"use server";
import { z } from "zod";
import { jobDraftSchema } from "@gigwura/shared/schemas/marketplace";
import {
  saveJobDraft,
  submitJob,
  closeJob,
  cancelJob,
  keepJobOpen,
  markJobFilled,
  inviteToJob,
} from "@gigwura/server/jobs/index";
import { ownedJob } from "@gigwura/server/jobs/common";
import { action } from "@/lib/action";
export const saveDraft = action(
  z.strictObject({ jobId: z.uuid().optional(), draft: jobDraftSchema }),
  (input, { tx, user }) => saveJobDraft(tx, user.id, input.draft, input.jobId),
);
export const postJob = action(
  z.strictObject({ jobId: z.uuid() }),
  (input, { tx, user }) => submitJob(tx, user.id, input.jobId),
);
export const changeJobStatus = action(
  z.strictObject({
    jobId: z.uuid(),
    intent: z.enum(["close", "fill", "cancel", "keep"]),
  }),
  async (input, { tx, user }) => {
    if (input.intent === "close") return closeJob(tx, user.id, input.jobId);
    if (input.intent === "cancel") return cancelJob(tx, user.id, input.jobId);
    if (input.intent === "keep") {
      await keepJobOpen(tx, user.id, input.jobId);
      return null;
    }
    await ownedJob(tx, user.id, input.jobId);
    return markJobFilled(tx, input.jobId);
  },
);
export const inviteFreelancer = action(
  z.strictObject({ jobId: z.uuid(), freelancerId: z.uuid() }),
  (input, { tx, user }) =>
    inviteToJob(tx, user.id, input.jobId, input.freelancerId),
);
