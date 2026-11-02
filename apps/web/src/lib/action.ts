import "server-only";
import { getDatabase, withTx, users } from "@gigwura/db";
import { eq, sql } from "drizzle-orm";
import {
  createAction,
  createServiceAction,
  type ActionDependencies,
} from "@gigwura/server/action";
import { createLogger } from "@gigwura/server/log";
import { captureException, flush } from "@sentry/nextjs";
import { createClient } from "./supabase/server";
const dependencies: ActionDependencies = {
  async getSessionUser() {
    const supabase = await createClient();
    // getUser validates with Auth, including revocation. Never trust getSession payloads.
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const [user] = await getDatabase()
      .select({
        id: users.id,
        status: users.status,
        suspension: users.suspension,
      })
      .from(users)
      .where(eq(users.id, data.user.id));
    return user ?? null;
  },
  withTx,
  async consumeRateLimit(userId, rule) {
    const rows = await getDatabase().execute<{ allowed: boolean }>(
      sql`select public.consume_rate_limit(${`${rule.key}:${userId}`}, ${rule.capacity}, ${rule.refillPerSecond}) as allowed`,
    );
    return rows[0]?.allowed === true;
  },
  async reportError(error) {
    createLogger(crypto.randomUUID())("action.failed", { error });
    captureException(error);
    if (process.env.SENTRY_DSN) await flush(2000);
  },
};
export const action = createAction(dependencies);
export const serviceAction = createServiceAction(dependencies);
