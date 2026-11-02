import "server-only";
import type { ComponentProps } from "react";
import { JobEditor as Editor } from "./editor";
import { JobActions as Actions, InviteButton as Invite } from "./actions";
import { AttachmentList as Attachments } from "./attachment-list";
import {
  saveDraft,
  postJob,
  changeJobStatus,
  inviteFreelancer,
} from "@/server/jobs/actions";
import { downloadAttachment } from "@/server/jobs/attachments";
export function JobEditor(
  props: Omit<ComponentProps<typeof Editor>, "saveDraft" | "postJob">,
) {
  return <Editor {...props} saveDraft={saveDraft} postJob={postJob} />;
}
export function JobActions(
  props: Omit<ComponentProps<typeof Actions>, "changeJobStatus">,
) {
  return <Actions {...props} changeJobStatus={changeJobStatus} />;
}
export function InviteButton(
  props: Omit<ComponentProps<typeof Invite>, "inviteFreelancer">,
) {
  return <Invite {...props} inviteFreelancer={inviteFreelancer} />;
}
export function AttachmentList(
  props: Omit<ComponentProps<typeof Attachments>, "downloadAttachment">,
) {
  return <Attachments {...props} downloadAttachment={downloadAttachment} />;
}
