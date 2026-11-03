"use server";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import { createConfigActions } from "@gigwura/server/admin/config";
import { createTaxonomyActions } from "@gigwura/server/admin/taxonomy";
import { createAdminUsers } from "@gigwura/server/admin/users";
import { createAdminManagement } from "@gigwura/server/admin/management";
import type { AdminRequirement } from "@gigwura/server/admin/context";
import { withAdmin } from "./context";
import { revalidatePath } from "next/cache";
async function execute(
  scope: AdminRequirement,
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

export async function resolveIdentity(input: unknown) {
  const { createAdminOperations } =
    await import("@gigwura/server/admin/operations");
  return execute("moderation", (id) =>
    createAdminOperations().resolveIdentity(id, input),
  );
}
export async function reviewCredential(input: unknown) {
  const { createAdminOperations } =
    await import("@gigwura/server/admin/operations");
  return execute("moderation", (id) =>
    createAdminOperations().reviewCredential(id, input),
  );
}
export async function moderateService(input: unknown) {
  const { createAdminOperations } =
    await import("@gigwura/server/admin/operations");
  return execute("moderation", (id) =>
    createAdminOperations().moderateService(id, input),
  );
}

export async function changePayout(input: unknown) {
  const { configurePayments } = await import("../payments/configure");
  configurePayments();
  const { createAdminPayments } =
    await import("@gigwura/server/admin/payments");
  return execute("finance", (id) => createAdminPayments().change(id, input));
}
export async function runReconcile() {
  const { createAdminPayments } =
    await import("@gigwura/server/admin/payments");
  return execute("finance", (id) => createAdminPayments().reconcile(id));
}
export async function changeConcierge(input: unknown) {
  const { configureConcierge } = await import("../concierge/configure");
  configureConcierge();
  const { createAdminConcierge } =
    await import("@gigwura/server/admin/concierge");
  return execute("support", (id) => createAdminConcierge().change(id, input));
}
export async function searchConciergeCandidates(
  query: string | import("@gigwura/server/search/input").SearchInput,
) {
  const { createAdminConcierge } =
    await import("@gigwura/server/admin/concierge");
  return withAdmin("support", (id) =>
    createAdminConcierge().candidates(id, query),
  );
}
export async function moderateJob(input: unknown) {
  const { createAdminModeration } =
    await import("@gigwura/server/admin/moderation");
  return execute("moderation", (id) =>
    createAdminModeration().change(id, input),
  );
}

export async function handleTrustReport(input: unknown) {
  const { createAdminTrust } = await import("@gigwura/server/admin/trust");
  return execute(["support", "moderation"], (id) =>
    createAdminTrust().handleReport(id, input),
  );
}
export async function decideTrustDispute(input: unknown) {
  const { configurePayments } = await import("../payments/configure");
  configurePayments();
  const { createAdminTrust } = await import("@gigwura/server/admin/trust");
  return execute("support", (id) =>
    createAdminTrust().decideDispute(id, input),
  );
}

export async function retryAdminRefund(input: unknown) {
  const { configurePayments } = await import("../payments/configure");
  configurePayments();
  const { createAdminRefunds } = await import("@gigwura/server/admin/refunds");
  return execute("finance", (id) => createAdminRefunds().retry(id, input));
}
