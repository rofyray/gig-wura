import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, disputes, deliveries, contracts } from "@gigwura/db";
import { eq, and, sql } from "drizzle-orm";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { requireAdmin } from "@gigwura/server/admin/context";
import { writeAudit } from "@gigwura/server/admin/action";
import { withAdmin } from "../../../../../server/admin/context";
import { createAdminClient } from "../../../../../lib/supabase/admin";
const querySchema = z.union([
  z.strictObject({
    id: z.uuid(),
    delivery: z.uuid(),
    index: z.coerce.number().int().min(0).max(19),
  }),
  z.strictObject({
    id: z.uuid(),
    source: z.literal("response"),
    index: z.coerce.number().int().min(0).max(9),
  }),
  z.strictObject({
    id: z.uuid(),
    source: z.literal("evidence"),
    note: z.coerce.number().int().min(0).max(20),
    index: z.coerce.number().int().min(0).max(9),
  }),
]);
export async function GET(request: Request) {
  const parsed = querySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return new Response(null, { status: 400 });
  const query = parsed.data;
  try {
    return await withAdmin("support", async (adminId) => {
      const db = getDatabase();
      const reference = await db.transaction(async (tx) => {
        const actor = await requireAdmin("support", adminId, tx);
        const [row] = await tx
          .select({
            contractId: contracts.id,
            clientId: contracts.clientId,
            freelancerId: contracts.freelancerId,
            openedBy: disputes.openedBy,
            againstId: disputes.againstId,
            evidence: disputes.evidence,
            response: disputes.response,
          })
          .from(disputes)
          .innerJoin(contracts, eq(contracts.id, disputes.contractId))
          .where(eq(disputes.id, query.id));
        if (!row) return null;
        let file: z.infer<typeof attachmentSchema> | undefined;
        let bucket: "contract-files" | "dispute-evidence" = "dispute-evidence";
        let owner: string | undefined;
        if ("delivery" in query) {
          const [delivery] = await tx
            .select({ files: deliveries.files })
            .from(deliveries)
            .innerJoin(
              disputes,
              and(
                eq(deliveries.milestoneId, disputes.milestoneId),
                eq(deliveries.contractId, disputes.contractId),
              ),
            )
            .where(
              and(eq(disputes.id, query.id), eq(deliveries.id, query.delivery)),
            );
          const files = z.array(attachmentSchema).safeParse(delivery?.files);
          file = files.success ? files.data[query.index] : undefined;
          bucket = "contract-files";
          owner = [row.clientId, row.freelancerId].find((userId) =>
            file?.path.startsWith(`${row.contractId}/${userId}/`),
          );
        } else if (query.source === "response") {
          const response = z
            .object({ evidence: z.array(attachmentSchema) })
            .safeParse(row.response);
          file = response.success
            ? response.data.evidence[query.index]
            : undefined;
          owner = row.againstId;
        } else {
          const evidence = z
            .array(
              z.object({ userId: z.uuid(), files: z.array(attachmentSchema) }),
            )
            .safeParse(row.evidence);
          const note = evidence.success ? evidence.data[query.note] : undefined;
          file = note?.files[query.index];
          owner = note?.userId;
        }
        if (
          !file ||
          !owner ||
          ![row.clientId, row.freelancerId].includes(owner) ||
          !file.path.startsWith(
            `${bucket === "contract-files" ? row.contractId : query.id}/${owner}/`,
          )
        )
          return null;
        const [object] = await tx.execute<{
          metadata: { size?: number; mimetype?: string };
        }>(
          sql`select metadata from storage.objects where bucket_id=${bucket} and name=${file.path}`,
        );
        if (
          !object ||
          Number(object.metadata.size) !== file.size ||
          object.metadata.mimetype !== file.mime
        )
          return null;
        await writeAudit(
          tx,
          actor,
          "admin.dispute.evidence.view",
          { table: "disputes", id: query.id },
          null,
          {
            bucket,
            source: "delivery" in query ? "delivery" : query.source,
            index: query.index,
          },
          "",
        );
        return { bucket, path: file.path };
      });
      if (!reference) return new Response(null, { status: 404 });
      const { data, error } = await createAdminClient()
        .storage.from(reference.bucket)
        .createSignedUrl(reference.path, 300);
      if (error || !data) return new Response(null, { status: 404 });
      return NextResponse.redirect(data.signedUrl, {
        headers: {
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    });
  } catch {
    return new Response(null, { status: 403 });
  }
}
