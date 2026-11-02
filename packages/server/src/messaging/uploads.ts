import "server-only";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  contracts,
  users,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import {
  attachmentSchema,
  idSchema,
  storagePathSchema,
} from "@gigwura/shared/schemas/common";
import type { AttachmentRef } from "@gigwura/shared/schemas/messaging";
import { z } from "zod";
export const contractMimes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "video/mp4",
] as const;
export const contractUploadSchema = z.strictObject({
  contractId: idSchema,
  fileName: z.string().trim().min(1).max(255),
  mime: z.enum(contractMimes),
  size: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});
export interface ContractStorage {
  signUpload(path: string): Promise<{ signedUrl: string; token: string }>;
  signDownload(path: string): Promise<string>;
}
export async function requireContractParticipant(
  db: Database | Transaction,
  userId: string,
  contractId: string,
) {
  const [contract] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, idSchema.parse(contractId)));
  const [user] = await db
    .select({ status: users.status })
    .from(users)
    .where(eq(users.id, userId));
  if (!user || user.status !== "active") throw new DomainError("SUSPENDED");
  if (!contract || ![contract.clientId, contract.freelancerId].includes(userId))
    throw new DomainError("FORBIDDEN");
  return contract;
}
export async function validateAttachments(
  tx: Transaction,
  userId: string,
  contractId: string,
  attachments: AttachmentRef[],
) {
  for (const attachment of attachments) {
    attachmentSchema.parse(attachment);
    if (
      !attachment.path.startsWith(`${contractId}/${userId}/`) ||
      !contractMimes.includes(attachment.mime as (typeof contractMimes)[number])
    )
      throw new DomainError("FORBIDDEN");
    const [object] = await tx.execute<{
      metadata: { size?: number; mimetype?: string };
    }>(
      sql`select metadata from storage.objects where bucket_id='contract-files' and name=${attachment.path}`,
    );
    if (
      !object ||
      Number(object.metadata?.size) !== attachment.size ||
      object.metadata?.mimetype !== attachment.mime
    )
      throw new DomainError("FORBIDDEN");
  }
}
export function createContractUploads(
  storage: ContractStorage,
  db: Database = getDatabase(),
) {
  return {
    async signContractUpload(
      userId: string,
      input: z.infer<typeof contractUploadSchema>,
    ) {
      const value = contractUploadSchema.parse(input);
      const contract = await requireContractParticipant(
        db,
        userId,
        value.contractId,
      );
      const [count] = await db.execute<{ count: number }>(
        sql`select count(*)::int as count from storage.objects where bucket_id='contract-files' and lower(split_part(name,'/',1))=${contract.id}`,
      );
      if ((count?.count ?? 0) >= 200) throw new DomainError("VALIDATION");
      const safeName =
        value.fileName
          .replace(/[^a-zA-Z0-9._-]/g, "_")
          .replace(/^\.+/, "")
          .slice(-120) || "file";
      const path = `${contract.id}/${userId}/${randomUUID()}-${safeName}`;
      return { path, ...(await storage.signUpload(path)) };
    },
    async signContractDownload(userId: string, input: string) {
      const path = storagePathSchema.parse(input),
        contractId = path.split("/")[0]!;
      await requireContractParticipant(db, userId, contractId);
      const [object] = await db.execute(
        sql`select id from storage.objects where bucket_id='contract-files' and name=${path}`,
      );
      if (!object) throw new DomainError("FORBIDDEN");
      return { signedUrl: await storage.signDownload(path) };
    },
  };
}
