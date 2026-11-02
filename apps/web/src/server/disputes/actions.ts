"use server";
import { z } from "zod";
import { serviceAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
import {
  attachmentSchema,
  storagePathSchema,
} from "@gigwura/shared/schemas/common";
import {
  openDisputeSchema,
  openDispute,
  respondDispute,
  addDisputeEvidence,
  addOpeningEvidence,
} from "@gigwura/server/disputes/index";
import {
  createDisputeUploads,
  evidenceUploadSchema,
} from "@gigwura/server/disputes/uploads";
export const openDisputeAction = serviceAction(
  openDisputeSchema,
  (input, { user }) => openDispute(user.id, input),
);
export const respondDisputeAction = serviceAction(
  z.strictObject({
    disputeId: z.uuid(),
    statement: z.string().trim().min(50).max(3000),
    evidence: z.array(attachmentSchema).max(10).default([]),
  }),
  (input, { user }) =>
    respondDispute(user.id, input.disputeId, {
      statement: input.statement,
      evidence: input.evidence,
    }),
);
export const addDisputeEvidenceAction = serviceAction(
  z.strictObject({
    disputeId: z.uuid(),
    statement: z.string().trim().min(10).max(1000),
    evidence: z.array(attachmentSchema).max(3).default([]),
  }),
  (input, { user }) =>
    addDisputeEvidence(user.id, input.disputeId, {
      statement: input.statement,
      evidence: input.evidence,
    }),
);
async function uploads() {
  const client = await createClient(),
    storage = client.storage.from("dispute-evidence");
  return createDisputeUploads({
    async signUpload(path) {
      const { data, error } = await storage.createSignedUploadUrl(path);
      if (error || !data) throw new Error("Evidence upload unavailable");
      return data;
    },
    async signDownload(path) {
      const { data, error } = await storage.createSignedUrl(path, 300);
      if (error || !data) throw new Error("Evidence unavailable");
      return data.signedUrl;
    },
  });
}
export const signEvidenceUploadAction = serviceAction(
  evidenceUploadSchema,
  async (input, { user }) => (await uploads()).upload(user.id, input),
);
export const signEvidenceDownloadAction = serviceAction(
  z.strictObject({ disputeId: z.uuid(), path: storagePathSchema }),
  async (input, { user }) =>
    (await uploads()).download(user.id, input.disputeId, input.path),
);

export const addOpeningEvidenceAction = serviceAction(
  z.strictObject({
    disputeId: z.uuid(),
    evidence: z.array(attachmentSchema).min(1).max(10),
  }),
  (input, { user }) =>
    addOpeningEvidence(user.id, input.disputeId, input.evidence),
);
