"use server";
import { z } from "zod";
import { serviceAction } from "@/lib/action";
import { reviewInputSchema } from "@gigwura/shared/schemas/trust";
import { submitReview, replyToReview } from "@gigwura/server/reviews/index";
export const submitReviewAction = serviceAction(
  reviewInputSchema,
  (input, { user }) => submitReview(user.id, input),
);
export const replyToReviewAction = serviceAction(
  z.strictObject({
    reviewId: z.uuid(),
    text: z.string().trim().min(10).max(600),
  }),
  (input, { user }) => replyToReview(user.id, input.reviewId, input.text),
);
