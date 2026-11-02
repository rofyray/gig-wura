import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { pgSchema, text, jsonb, uuid } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Transaction } from "@gigwura/db";
import type { JobDraft } from "@gigwura/shared/schemas/marketplace";
import { DomainError } from "@gigwura/shared/errors";
const objects = pgSchema("storage").table("objects", {
  id: uuid("id"),
  bucketId: text("bucket_id"),
  name: text("name"),
  metadata: jsonb("metadata"),
});
export async function validateJobAttachments(
  tx: Transaction,
  jobId: string,
  userId: string,
  attachments: JobDraft["attachments"],
) {
  if (!attachments.length) return;
  if (
    new Set(attachments.map((a) => a.path)).size !== attachments.length ||
    attachments.some(
      (a) =>
        !a.path.startsWith(`${jobId}/${userId}/`) ||
        a.path.split("/").length !== 3,
    )
  )
    throw new DomainError("FORBIDDEN");
  const stored = await tx
    .select()
    .from(objects)
    .where(
      and(
        eq(objects.bucketId, "job-attachments"),
        inArray(
          objects.name,
          attachments.map((a) => a.path),
        ),
      ),
    );
  for (const file of attachments) {
    const row = stored.find((r) => r.name === file.path);
    const meta = z
      .object({ size: z.number(), mimetype: z.string() })
      .safeParse(row?.metadata);
    if (
      !meta.success ||
      meta.data.size !== file.size ||
      meta.data.mimetype !== file.mime
    )
      throw new DomainError("VALIDATION");
  }
}
