"use server";
import { z } from "zod";
import { proposalInputSchema } from "@gigwura/shared/schemas/marketplace";
import { offerTermsSchema } from "@gigwura/shared/schemas/contracts";
import { decline_reason } from "@gigwura/shared/enums";
import {
  submitProposal,
  editProposal,
  withdrawProposal,
  shortlistProposal,
  declineProposal,
  messageProposal,
} from "@gigwura/server/proposals/index";
import { sendOffer } from "@gigwura/server/contracts/index";
import { action } from "@/lib/action";
export const sendProposal = action(proposalInputSchema, (input, { tx, user }) =>
  submitProposal(tx, user.id, input),
);
export const updateProposal = action(
  z.strictObject({ proposalId: z.uuid(), proposal: proposalInputSchema }),
  (input, { tx, user }) =>
    editProposal(tx, user.id, input.proposalId, input.proposal),
);
export const proposalAction = action(
  z.strictObject({
    proposalId: z.uuid(),
    intent: z.enum(["shortlist", "withdraw", "decline", "message"]),
    reason: z.enum(decline_reason).optional(),
  }),
  async (input, { tx, user }) => {
    if (input.intent === "shortlist")
      return shortlistProposal(tx, user.id, input.proposalId);
    if (input.intent === "withdraw")
      return withdrawProposal(tx, user.id, input.proposalId);
    if (input.intent === "message") {
      const c = await messageProposal(tx, user.id, input.proposalId);
      return { conversationId: c.id };
    }
    return declineProposal(
      tx,
      user.id,
      input.proposalId,
      input.reason ?? "other",
    );
  },
);
export const sendProposalOffer = action(
  z.strictObject({ proposalId: z.uuid(), terms: offerTermsSchema }),
  async (input, { tx, user }) => {
    const offer = await sendOffer(
      user.id,
      { source: "proposal", proposalId: input.proposalId, terms: input.terms },
      tx,
    );
    return { offerId: offer.id };
  },
);
