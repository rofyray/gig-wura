import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
export function createDatabase(url: string) {
  const ca = process.env.DATABASE_CA_CERT;
  if (new URL(url).hostname.endsWith(".pooler.supabase.com") && !ca)
    throw new Error("DATABASE_CA_CERT is required for Supabase pooler TLS");
  const connection = postgres(url, {
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}),
  });
  return { db: drizzle(connection, { schema }), close: () => connection.end() };
}
export type Database = ReturnType<typeof createDatabase>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
let cached: ReturnType<typeof createDatabase> | undefined;
export function getDatabase(): Database {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  cached ??= createDatabase(url);
  return cached.db;
}
export function withTx<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return getDatabase().transaction(fn);
}
