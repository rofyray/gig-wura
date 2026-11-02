import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase } from "@gigwura/db";
import { sql } from "drizzle-orm";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
import { createAdminQueues } from "@gigwura/server/admin/queues";
import { withAdmin } from "../../../../../server/admin/context";
import { createAdminClient } from "../../../../../lib/supabase/admin";
export async function GET(request: Request) {
  const parsed = z
    .uuid()
    .safeParse(new URL(request.url).searchParams.get("id"));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    return await withAdmin("moderation", async (actor) => {
      const credential = await createAdminQueues().verification(
        actor,
        parsed.data,
        "credentials",
      );
      if (
        credential.kind !== "credentials" ||
        !credential.evidencePath ||
        !storagePathSchema.safeParse(credential.evidencePath).success ||
        !credential.evidencePath.startsWith(`${credential.userId}/`)
      )
        return new Response(null, { status: 404 });
      const [object] = await getDatabase().execute(
        sql`select id from storage.objects where bucket_id='credentials' and name=${credential.evidencePath}`,
      );
      if (!object) return new Response(null, { status: 404 });
      const { data, error } = await createAdminClient()
        .storage.from("credentials")
        .createSignedUrl(credential.evidencePath, 300);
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
