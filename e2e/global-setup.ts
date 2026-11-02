import { randomBytes } from "node:crypto";
import { createFixtureDatabase } from "./fixtures/auth";

/** One local operator per test run, shared by all browser projects. */
export default async function setup() {
  const email = process.env.OPS_EMAIL;
  if (email !== "gigwura-e2e-ops@example.test")
    throw new Error(
      "Browser fixtures require the dedicated local operations address",
    );
  const db = createFixtureDatabase(); // Rejects hosted Supabase endpoints.
  let existingId: string | undefined;
  for (let page = 1; ; page++) {
    const listed = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (listed.error)
      throw new Error("Could not inspect the local operations fixture");
    const existing = listed.data.users.find(
      (user) => user.email === email,
    );
    if (existing) {
      if (existing.app_metadata.test_fixture !== "gigwura-e2e-ops")
        throw new Error(
          "Refusing to use an account outside the operations fixture",
        );
      existingId = existing.id;
      break;
    }
    if (listed.data.users.length < 1000) break;
  }
  const created = existingId ? null : await createOperator(email);
  const id = existingId ?? created!;
  async function createOperator(email: string) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: randomBytes(32).toString("base64url"),
      email_confirm: true,
      user_metadata: { display_name: "Test operations" },
      app_metadata: {
        test_fixture: "gigwura-e2e-ops",
        role: "admin",
        admin_scopes: ["support"],
      },
    });
    if (error || !data.user)
      throw new Error("Could not prepare the local operations fixture");
    return data.user.id;
  }
  return async () => {
    for (const table of ["notification_outbox", "notifications"] as const) {
      const removed = await db.from(table).delete().eq("user_id", id);
      if (removed.error)
        throw new Error("Could not remove local operations notifications");
    }
    const result = await db.auth.admin.deleteUser(id);
    if (result.error)
      throw new Error("Could not remove the local operations fixture");
  };
}
