"use server";
import { z } from "zod";
import {
  createContractUploads,
  contractUploadSchema,
} from "@gigwura/server/messaging/uploads";
import { serviceAction } from "../../lib/action";
import { createAdminClient } from "../../lib/supabase/admin";
function uploads() {
  const bucket = createAdminClient().storage.from("contract-files");
  return createContractUploads({
    async signUpload(path) {
      const { data, error } = await bucket.createSignedUploadUrl(path, {
        upsert: false,
      });
      if (error || !data) throw new Error("Contract upload signing failed");
      return { signedUrl: data.signedUrl, token: data.token };
    },
    async signDownload(path) {
      const { data, error } = await bucket.createSignedUrl(path, 300);
      if (error || !data) throw new Error("Contract download signing failed");
      return data.signedUrl;
    },
  });
}
export const signContractUpload = serviceAction(
  contractUploadSchema,
  (input, { user }) => uploads().signContractUpload(user.id, input),
);
export const signContractDownload = serviceAction(
  z.strictObject({ path: z.string() }),
  (input, { user }) => uploads().signContractDownload(user.id, input.path),
);
