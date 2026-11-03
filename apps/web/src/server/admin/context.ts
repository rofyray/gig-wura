import "server-only";
import { redirect, forbidden } from "next/navigation";
import { withAuthContext } from "@gigwura/server/auth/context";
import {
  requireAdmin as requireScope,
  requireAdminAny,
  adminScopes,
  type AdminRequirement,
} from "@gigwura/server/admin/context";
import { DomainError } from "@gigwura/shared/errors";
import { getVerifiedAuthContext } from "../auth/session";
/** Fresh Auth authority for every call; server actions never accept an actor ID. */
export async function withAdmin<T>(
  scope: AdminRequirement,
  run: (id: string) => Promise<T>,
) {
  const context = await getVerifiedAuthContext();
  if (!context) throw new DomainError("UNAUTHENTICATED");
  return withAuthContext(context, async () => {
    if (typeof scope === "string") await requireScope(scope, context.userId);
    else await requireAdminAny(scope, context.userId);
    return run(context.userId);
  });
}
export async function getAdminContext(scope?: AdminRequirement) {
  const context = await getVerifiedAuthContext();
  if (!context) redirect("/sign-in?next=%2Fadmin");
  if (context.appMetadata.role !== "admin") redirect("/");
  const required =
    typeof scope === "string"
      ? scope
      : scope
        ? scope.find(
            (s) =>
              context.appMetadata.admin_scopes?.includes(s) ||
              context.appMetadata.admin_scopes?.includes("super"),
          )
        : adminScopes.find((s) =>
            context.appMetadata.admin_scopes?.includes(s),
          );
  if (!required) forbidden();
  try {
    return await withAuthContext(context, () =>
      requireScope(required, context.userId),
    );
  } catch (error) {
    if (error instanceof DomainError && error.code === "FORBIDDEN") forbidden();
    throw error;
  }
}
export const requireAdmin = getAdminContext;
