import { afterAll, beforeAll, expect, it } from "vitest";
import { localClients } from "./harness";

const { actor, admin, anonymous } = localClients();
let user: Awaited<ReturnType<typeof actor>> | undefined;
let operator: Awaited<ReturnType<typeof actor>> | undefined;

beforeAll(async () => {
  user = await actor();
  operator = await actor("admin");
});
afterAll(async () => {
  for (const account of [user, operator]) {
    if (account) {
      await account.client.auth.signOut();
      const { error } = await admin.auth.admin.deleteUser(account.id);
      if (error) throw error;
    }
  }
});

// Admin claims authorize server actions; they never grant direct private-table access.
it.each([
  "kyc_verifications",
  "platform_config",
  "platform_config_history",
  "ledger_accounts",
  "ledger_transactions",
  "ledger_postings",
  "notification_outbox",
  "scheduled_tasks",
  "webhook_events",
  "rate_limits",
  "audit_logs",
  "safety_events",
  "sms_log",
  "step_up_tokens",
  "admin_notes",
  "data_rights_requests",
])("keeps %s server-only for all browser identities", async (table) => {
  for (const client of [anonymous, user!.client, operator!.client]) {
    const read = await client.from(table).select("*").limit(1);
    expect(read.error?.code).toBe("42501");
    expect(read.data).toBeNull();
  }
  // Proves that the denied query targeted an existing, accessible relation.
  const serviceRead = await admin.from(table).select("*").limit(1);
  expect(serviceRead.error).toBeNull();
});

it.each(["categories", "subcategories", "templates"])(
  "allows public catalogue reads but denies catalogue writes to %s",
  async (table) => {
    for (const client of [anonymous, user!.client, operator!.client]) {
      const read = await client.from(table).select("*").limit(1);
      expect(read.error).toBeNull();
      expect(read.data).toHaveLength(1);
      const insert = await client.from(table).insert({});
      expect(insert.error?.code).toBe("42501");
    }
  },
);
