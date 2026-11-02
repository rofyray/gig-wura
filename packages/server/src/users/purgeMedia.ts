import "server-only";
import { sql } from "drizzle-orm";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { storagePathSchema } from "@gigwura/shared/schemas/common";
export interface MediaPurgeTarget {
  bucket: string;
  prefix: string;
}
/** Shared contract/dispute evidence is retained; only owned profile and uncontracted media is removed. */
export async function mediaPurgeTargets(
  userId: string,
  db: Database | Transaction = getDatabase(),
): Promise<MediaPurgeTarget[]> {
  const services = await db.execute<{ id: string }>(
    sql`select id from public.services where freelancer_id=${userId}::uuid`,
  );
  const jobs = await db.execute<{ id: string }>(
    sql`select j.id from public.jobs j where j.client_id=${userId}::uuid and not exists(select 1 from public.contracts c where c.job_id=j.id)`,
  );
  return [
    ...["avatars", "portfolio", "credentials", "data-exports"].map(
      (bucket) => ({ bucket, prefix: userId }),
    ),
    ...services.map((row) => ({ bucket: "service-media", prefix: row.id })),
    ...jobs.map((row) => ({ bucket: "job-attachments", prefix: row.id })),
  ];
}
export async function removeOwnedMedia(
  targets: MediaPurgeTarget[],
  storage: {
    list(
      bucket: string,
      prefix: string,
    ): Promise<{ name: string; id: string | null }[]>;
    remove(bucket: string, paths: string[]): Promise<void>;
  },
) {
  for (const target of targets) {
    const root = storagePathSchema.parse(target.prefix);
    async function removeFolder(prefix: string): Promise<void> {
      for (;;) {
        const entries = await storage.list(target.bucket, prefix);
        if (!entries.length) return;
        for (const item of entries) {
          if (
            item.name.includes("/") ||
            item.name === "." ||
            item.name === ".."
          )
            throw new Error("Invalid owned media name");
          const path = storagePathSchema.parse(`${prefix}/${item.name}`);
          if (!path.startsWith(`${root}/`))
            throw new Error("Invalid owned media path");
          if (item.id) await storage.remove(target.bucket, [path]);
          else await removeFolder(path);
        }
      }
    }
    await removeFolder(root);
  }
}
