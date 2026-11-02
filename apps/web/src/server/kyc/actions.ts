"use server";
import { z } from "zod";
import { serviceAction } from "../../lib/action";
import {
  startVerificationSchema,
  submitCredentialSchema,
  credentialDecisionSchema,
} from "@gigwura/server/kyc/index";
import { kyc, professionalCredentials } from "./context";

export const startVerification = serviceAction(
  startVerificationSchema,
  (input, { user }) => kyc.startVerification(user.id, input),
);
export const markSubmitted = serviceAction(
  z.strictObject({
    verificationId: z.uuid(),
    providerJobId: z.string().min(1).max(120),
  }),
  (input, { user }) =>
    kyc.markSubmitted(user.id, input.verificationId, input.providerJobId),
);
export const getMyVerificationStatus = serviceAction(
  z.strictObject({}),
  (_input, { user }) => kyc.getMyVerificationStatus(user.id),
);
export const submitCredential = serviceAction(
  submitCredentialSchema,
  (input, { user }) => professionalCredentials.submitCredential(user.id, input),
);
export const listManualReviews = serviceAction(
  z.strictObject({}),
  (_input, { user }) => kyc.listManualReviews(user.id),
);
export const resolveManualReview = serviceAction(
  z.strictObject({
    verificationId: z.uuid(),
    decision: z.enum(["verified", "failed"]),
    note: z.string().trim().min(1).max(1000),
  }),
  (input, { user }) =>
    kyc.resolveManualReview(
      user.id,
      input.verificationId,
      input.decision,
      input.note,
    ),
);
export const resetAttempts = serviceAction(
  z.strictObject({
    userId: z.uuid(),
    note: z.string().trim().min(1).max(1000),
  }),
  (input, { user }) => kyc.resetAttempts(user.id, input.userId, input.note),
);
export const reviewCredential = serviceAction(
  z.strictObject({ id: z.uuid(), decision: credentialDecisionSchema }),
  (input, { user }) =>
    professionalCredentials.reviewCredential(user.id, input.id, input.decision),
);

export const abandonVerification = serviceAction(
  z.strictObject({ verificationId: z.uuid() }),
  (input, { user }) => kyc.abandonVerification(user.id, input.verificationId),
);
