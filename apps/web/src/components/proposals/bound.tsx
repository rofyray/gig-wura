import "server-only";
import type { ComponentProps } from "react";
import { ProposalForm as Form } from "./form";
import { ProposalCard as Card } from "./card";
import {
  sendProposal,
  updateProposal,
  proposalAction,
  sendProposalOffer,
} from "@/server/proposals/actions";
import { downloadAttachment } from "@/server/jobs/attachments";
export function ProposalForm(
  props: Omit<ComponentProps<typeof Form>, "sendProposal" | "updateProposal">,
) {
  return (
    <Form
      {...props}
      sendProposal={sendProposal}
      updateProposal={updateProposal}
    />
  );
}
export function ProposalCard(
  props: Omit<
    ComponentProps<typeof Card>,
    | "sendProposal"
    | "updateProposal"
    | "proposalAction"
    | "sendProposalOffer"
    | "downloadAttachment"
  >,
) {
  return (
    <Card
      {...props}
      sendProposal={sendProposal}
      updateProposal={updateProposal}
      proposalAction={proposalAction}
      sendProposalOffer={sendProposalOffer}
      downloadAttachment={downloadAttachment}
    />
  );
}
