"use server";
import { z } from "zod";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
import { DomainError } from "@gigwura/shared/errors";
import { serviceAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";
export const downloadAttachment = serviceAction(
  z.strictObject({ path: storagePathSchema }),
  async ({ path }) => {
    const client = await createClient();
    const signed = await client.storage
      .from("job-attachments")
      .createSignedUrl(path, 60, { download: true });
    if (signed.error || !signed.data) throw new DomainError("FORBIDDEN");
    return { url: signed.data.signedUrl };
  },
);
