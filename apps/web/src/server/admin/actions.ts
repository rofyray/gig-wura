"use server";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import { createConfigActions } from "@gigwura/server/admin/config";
import { createTaxonomyActions } from "@gigwura/server/admin/taxonomy";
import { createAdminUsers } from "@gigwura/server/admin/users";
import { createAdminManagement } from "@gigwura/server/admin/management";
import type { AdminScope } from "@gigwura/server/admin/context";
import { withAdmin } from "./context";
import { revalidatePath } from "next/cache";
async function execute(
  scope: AdminScope,
  run: (id: string) => Promise<unknown>,
) {
  try {
    const data = await withAdmin(scope, run);
    revalidatePath("/admin", "layout");
    return { ok: true as const, data };
  } catch (error) {
    return {
      ok: false as const,
      errorKey:
        error instanceof DomainError
          ? errorCopyKey(error.code)
          : "errors.generic",
    };
  }
}
export async function saveConfig(input: unknown) {
  return execute("super", (id) => createConfigActions().save(id, input));
}
export async function restoreConfig(input: unknown) {
  return execute("super", (id) => createConfigActions().restore(id, input));
}
export async function saveTaxonomy(input: unknown) {
  return execute("super", (id) => createTaxonomyActions().save(id, input));
}
export async function deleteTaxonomy(input: unknown) {
  return execute("super", (id) => createTaxonomyActions().remove(id, input));
}
export async function addAdminNote(input: unknown) {
  return execute("support", (id) => createAdminUsers().addNote(id, input));
}
export async function setAdminScopes(input: unknown) {
  return execute("super", (id) => createAdminManagement().setScopes(id, input));
}
export async function setProfilePublication(input: unknown) {
  return execute("moderation", (id) =>
    createAdminUsers().setPublication(id, input),
  );
}
export async function decideApplication(input: unknown) {
  return execute("moderation", (id) =>
    createAdminUsers().decideApplication(id, input),
  );
}
