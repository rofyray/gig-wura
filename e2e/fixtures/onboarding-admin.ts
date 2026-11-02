import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createDatabase } from "../../packages/db/src/index";
import { createUserServices } from "../../packages/server/src/users/index";
import { withAuthContext } from "../../packages/server/src/auth/context";
const userId = process.argv[2];
const decision = process.argv[3] ?? "approved";
if (decision !== "approved" && decision !== "changes_requested")
  throw new Error("Unsupported test decision");
const databaseUrl = process.env.DATABASE_URL!,
  supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (
  !userId ||
  !["localhost", "127.0.0.1"].includes(new URL(databaseUrl).hostname) ||
  !["localhost", "127.0.0.1"].includes(new URL(supabaseUrl).hostname)
)
  throw new Error("Disposable local fixtures only");
const admin = createClient(
  supabaseUrl,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const target = await admin.auth.admin.getUserById(userId);
if (target.error || !target.data.user.app_metadata.test_fixture)
  throw new Error("Expected disposable freelancer fixture");
const fixture = await admin.auth.admin.createUser({
  email: `e2e-onb-reviewer-${randomUUID()}@example.test`,
  email_confirm: true,
  user_metadata: { display_name: "Onboarding test reviewer" },
  app_metadata: {
    role: "admin",
    admin_scopes: ["moderation"],
    test_fixture: randomUUID(),
  },
});
if (fixture.error || !fixture.data.user)
  throw new Error("Could not create disposable reviewer");
const adminId = fixture.data.user.id,
  connection = createDatabase(databaseUrl);
let cleanupFailed = false;
try {
  await withAuthContext(
    {
      userId: adminId,
      sessionId: randomUUID(),
      amr: [],
      emailVerified: true,
      phoneVerified: false,
      appMetadata: { role: "admin", admin_scopes: ["moderation"] },
    },
    () =>
      createUserServices(connection.db).decideApplication(adminId, userId, {
        decision,
        reasons: decision === "changes_requested" ? ["other"] : [],
        ...(decision === "changes_requested"
          ? { note: "Please review the profile before resubmitting." }
          : {}),
      }),
  );
} finally {
  await connection.close();
  const softDelete = await admin.auth.admin.deleteUser(adminId, true);
  if (softDelete.error) cleanupFailed = true;
  const anonymize = await admin
    .from("users")
    .update({
      status: "deleted",
      display_name: "Deleted test reviewer",
      email: null,
      phone_e164: null,
      avatar_path: null,
    })
    .eq("id", adminId);
  if (anonymize.error) cleanupFailed = true;
}

if (cleanupFailed) throw new Error("Could not retire audited fixture reviewer");
