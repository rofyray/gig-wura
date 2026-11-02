import "server-only";
import { and, eq, or } from "drizzle-orm";
import {
  blocks,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
export async function isBlockedBetween(
  a: string,
  b: string,
  db: Database | Transaction = getDatabase(),
) {
  const [row] = await db
    .select({ id: blocks.blockerId })
    .from(blocks)
    .where(
      or(
        and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)),
        and(eq(blocks.blockerId, b), eq(blocks.blockedId, a)),
      ),
    )
    .limit(1);
  return !!row;
}
/** Create once per read request; never reuse the cache for authorizing mutations. */
export function createBlockChecker(db: Database | Transaction = getDatabase()) {
  const cache = new Map<string, Promise<boolean>>();
  return (a: string, b: string) => {
    const key = [a, b].sort().join(":");
    if (!cache.has(key)) cache.set(key, isBlockedBetween(a, b, db));
    return cache.get(key)!;
  };
}
