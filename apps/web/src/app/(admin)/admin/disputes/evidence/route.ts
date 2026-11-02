import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase, disputes, deliveries, contracts } from "@gigwura/db";
import { eq, and, sql } from "drizzle-orm";
import { attachmentSchema } from "@gigwura/shared/schemas/common";
import { withAdmin } from "../../../../../server/admin/context";
import { createAdminClient } from "../../../../../lib/supabase/admin";
export async function GET(request: Request) {
  const params = z
    .object({
      id: z.uuid(),
      delivery: z.uuid(),
      index: z.coerce.number().int().min(0).max(19),
    })
    .safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!params.success) return new Response(null, { status: 400 });
  try {
    return await withAdmin("support", async () => {
      const db = getDatabase(),
        [row] = await db
          .select({
            files: deliveries.files,
            contractId: contracts.id,
            clientId: contracts.clientId,
            freelancerId: contracts.freelancerId,
          })
          .from(disputes)
          .innerJoin(contracts, eq(contracts.id, disputes.contractId))
          .innerJoin(
            deliveries,
            and(
              eq(deliveries.milestoneId, disputes.milestoneId),
              eq(deliveries.contractId, disputes.contractId),
            ),
          )
          .where(
            and(
              eq(disputes.id, params.data.id),
              eq(deliveries.id, params.data.delivery),
            ),
          );
      const parsed = z.array(attachmentSchema).safeParse(row?.files),
        file = parsed.success ? parsed.data[params.data.index] : null;
      if (
        !row ||
        !file ||
        ![row.clientId, row.freelancerId].some((owner) =>
          file.path.startsWith(`${row.contractId}/${owner}/`),
        )
      )
        return new Response(null, { status: 404 });
      const [object] = await db.execute(
        sql`select id from storage.objects where bucket_id='contract-files' and name=${file.path}`,
      );
      if (!object) return new Response(null, { status: 404 });
      const { data, error } = await createAdminClient()
        .storage.from("contract-files")
        .createSignedUrl(file.path, 300);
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
