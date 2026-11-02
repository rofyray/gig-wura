import "server-only";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { requireAdminScope } from "../auth/admin";
export const adminScopes = [
  "support",
  "moderation",
  "finance",
  "super",
] as const;
export type AdminScope = (typeof adminScopes)[number];
export type AdminRequirement = AdminScope | readonly AdminScope[];
export interface AdminActor {
  adminId: string;
  scopes: string[];
}
export async function requireAdmin(
  scope: AdminScope,
  userId: string,
  db: Database | Transaction = getDatabase(),
): Promise<AdminActor> {
  return {
    adminId: userId,
    scopes: await requireAdminScope(userId, scope, db),
  };
}
export async function requireAdminAny(
  scopes: readonly AdminScope[],
  userId: string,
  db: Database | Transaction = getDatabase(),
): Promise<AdminActor> {
  const { currentAuthContext } = await import("../auth/context");
  const metadata = currentAuthContext(userId).appMetadata;
  const scope = scopes.find(
    (scope) =>
      metadata.admin_scopes?.includes(scope) ||
      metadata.admin_scopes?.includes("super"),
  );
  // The canonical guard below still checks the current active public account.
  return requireAdmin(scope ?? scopes[0] ?? "super", userId, db);
}
export function hasScope(scopes: readonly string[], scope: AdminScope) {
  return scopes.includes("super") || scopes.includes(scope);
}
export const adminNavigation: readonly {
  path: string;
  key: string;
  scope: AdminScope;
  alternativeScope?: AdminScope;
}[] = [
  { path: "/admin", key: "overview", scope: "support" },
  { path: "/admin/applications", key: "applications", scope: "moderation" },
  { path: "/admin/verification", key: "verification", scope: "moderation" },
  { path: "/admin/moderation", key: "moderation", scope: "moderation" },
  {
    path: "/admin/reports",
    key: "reports",
    scope: "support",
    alternativeScope: "moderation",
  },
  { path: "/admin/disputes", key: "disputes", scope: "support" },
  { path: "/admin/payments", key: "payments", scope: "finance" },
  { path: "/admin/concierge", key: "concierge", scope: "support" },
  { path: "/admin/contracts", key: "contracts", scope: "support" },
  { path: "/admin/users", key: "users", scope: "support" },
  { path: "/admin/config", key: "config", scope: "finance" },
  { path: "/admin/taxonomy", key: "taxonomy", scope: "super" },
  { path: "/admin/audit", key: "audit", scope: "super" },
];
