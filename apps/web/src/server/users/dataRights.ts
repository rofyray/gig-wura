import "server-only";
import { createDataRights } from "@gigwura/server/users/dataRights";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
import { notify } from "@gigwura/server/notify/index";
import { createAdminClient } from "../../lib/supabase/admin";
export function dataRights() {
  const admin = createAdminClient();
  const bucket = admin.storage.from("data-exports");
  return createDataRights({
    storage: {
      async put(path, bytes) {
        const { error } = await bucket.upload(path, bytes, {
          contentType: "application/json",
          upsert: true,
        });
        if (error) throw new Error("Private export upload failed");
      },
      async get(path) {
        const { data, error } = await bucket.download(path);
        if (error || !data) throw new Error("Private export download failed");
        return new Uint8Array(await data.arrayBuffer());
      },
      async remove(paths) {
        const { error } = await bucket.remove(paths);
        if (error) throw new Error("Private export expiry failed");
      },
    },
    async sendReady(tx, userId, requestId) {
      await notify(
        tx,
        userId,
        "account_status",
        { state: "export_ready", requestId },
        { email: true },
      );
    },
    async purgeIdentity(userId) {
      for (const bucketName of [
        "avatars",
        "portfolio",
        "service-media",
        "contract-files",
        "job-attachments",
        "credentials",
        "dispute-evidence",
        "data-exports",
      ]) {
        const storage = admin.storage.from(bucketName);
        async function removeFolder(prefix: string): Promise<void> {
          // Drain the first page repeatedly; deleting shifts subsequent offsets.
          for (;;) {
            const { data, error } = await storage.list(prefix, { limit: 100 });
            if (error) throw new Error("Personal storage listing failed");
            if (!data?.length) break;
            for (const item of data) {
              const path = storagePathSchema.parse(`${prefix}/${item.name}`);
              if (!path.startsWith(`${userId}/`))
                throw new Error("Invalid personal storage path");
              if (item.id) {
                const result = await storage.remove([path]);
                if (result.error)
                  throw new Error("Personal storage removal failed");
              } else await removeFolder(path);
            }
          }
        }
        await removeFolder(userId);
      }
      // Auth soft deletion preserves the FK identity used by retained ledger/receipt rows.
      const { error } = await admin.auth.admin.deleteUser(userId, true);
      if (error) throw new Error("Auth identity purge failed");
    },
  });
}
export async function exportDownload(
  userId: string,
  requestId: string,
  token: string,
) {
  return dataRights().downloadExport(userId, requestId, token);
}
