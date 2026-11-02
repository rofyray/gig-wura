import "server-only";
import { sql } from "drizzle-orm";
import type { Database } from "@gigwura/db";
export async function pingDatabase(db: Database) {
  await db.execute(sql`select 1`);
}
