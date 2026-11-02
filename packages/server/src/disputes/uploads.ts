import "server-only";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { disputes, getDatabase, type Transaction } from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";
import { z } from "zod";
import { active, type Connection } from "../trust/common";
import { contractMimes, type ContractStorage } from "../messaging/uploads";
export async function validateEvidence(
  tx: Transaction,
  userId: string,
  id: string,
  files: AttachmentRef[],
) {
  for (const file of files) {
    attachmentSchema.parse(file);
    if (
      !file.path.startsWith(`${id}/${userId}/`) ||
      !contractMimes.includes(file.mime as (typeof contractMimes)[number])
    )
      throw new DomainError("FORBIDDEN");
    const [object] = await tx.execute<{
      metadata: { size?: number; mimetype?: string };
    }>(
      sql`select metadata from storage.objects where bucket_id='dispute-evidence' and name=${file.path}`,
    );
    if (
      !object ||
      Number(object.metadata.size) !== file.size ||
      object.metadata.mimetype !== file.mime
    )
      throw new DomainError("FORBIDDEN");
  }
}
export const evidenceUploadSchema = z.strictObject({
  disputeId: z.uuid(),
  fileName: z.string().min(1).max(255),
  mime: z.enum(contractMimes),
  size: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});
export function createDisputeUploads(
  storage: ContractStorage,
  db: Connection = getDatabase(),
) {
  return {
    async upload(userId: string, input: unknown) {
      const data = evidenceUploadSchema.parse(input);
      await active(db, userId);
      const [d] = await db
        .select()
        .from(disputes)
        .where(eq(disputes.id, data.disputeId));
      if (
        !d ||
        ![d.openedBy, d.againstId].includes(userId) ||
        !["awaiting_response", "under_review"].includes(d.state)
      )
        throw new DomainError("FORBIDDEN");
      const path = `${d.id}/${userId}/${randomUUID()}`;
      return { path, ...(await storage.signUpload(path)) };
    },
    async download(userId: string, id: string, path: string) {
      const [d] = await db
        .select()
        .from(disputes)
        .where(eq(disputes.id, z.uuid().parse(id)));
      if (
        !d ||
        ![d.openedBy, d.againstId].includes(userId) ||
        !path.startsWith(`${id}/`)
      )
        throw new DomainError("FORBIDDEN");
      // Only a reference attached to the dispute may be downloaded.
      const hasPath = (v: unknown): boolean =>
        Array.isArray(v)
          ? v.some(hasPath)
          : !!v &&
            typeof v === "object" &&
            Object.entries(v).some(([key, value]) =>
              key === "path" ? value === path : hasPath(value),
            );
      if (!hasPath(d.evidence) && !hasPath(d.response))
        throw new DomainError("FORBIDDEN");
      return { url: await storage.signDownload(path) };
    },
  };
}
