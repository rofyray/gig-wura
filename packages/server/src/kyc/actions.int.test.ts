import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  freelancerProfiles,
  users,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { createKycService } from "./service";
import { createCredentialService } from "./credentials";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  clients = localClients();
let actor: Awaited<ReturnType<typeof clients.actor>>;
let outerTransactions = 0;
vi.mock("../../../../apps/web/src/lib/action", async () => {
  const { createAction, createServiceAction } = await import("../action");
  const deps = {
    getSessionUser: () =>
      Promise.resolve({ id: actor.id, status: "active" as const }),
    withTx: <T>(handler: (tx: Transaction) => Promise<T>) => {
      outerTransactions++;
      return db.transaction(async (tx) => {
        // If an outer transaction is accidentally restored, bound the resulting
        // five-connection deadlock so this regression fails instead of hanging CI.
        await tx.execute(
          sql`set local idle_in_transaction_session_timeout = '2s'`,
        );
        return handler(tx);
      });
    },
    consumeRateLimit: () => Promise.resolve(true),
    reportError: () => {},
  };
  return {
    action: createAction(deps),
    serviceAction: createServiceAction(deps),
  };
});
vi.mock("../../../../apps/web/src/server/kyc/context", () => ({
  kyc: createKycService({ db }),
  professionalCredentials: createCredentialService({ db }),
}));
beforeAll(async () => {
  actor = await clients.actor();
  await db
    .update(users)
    .set({ isFreelancer: true })
    .where(eq(users.id, actor.id));
  await db
    .insert(freelancerProfiles)
    .values({ userId: actor.id, handle: `pool-${actor.id.slice(0, 12)}` });
});
afterAll(async () => {
  if (actor) {
    await db
      .delete(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, actor.id));
    await actor.client.auth.signOut();
    await clients.admin.auth.admin.deleteUser(actor.id);
  }
  await close();
});
it("five parallel actual KYC action bindings finish with database pool max five", async () => {
  const actions = await import("../../../../apps/web/src/server/kyc/actions");
  const results = await Promise.all(
    Array.from({ length: 5 }, () => actions.getMyVerificationStatus({})),
  );
  expect(results.every((result) => result.ok)).toBe(true);
  expect(outerTransactions).toBe(0);
}, 10000);
