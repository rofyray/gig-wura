"use server";
import { revalidatePath } from "next/cache";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import { createAdminUserSuspension } from "@gigwura/server/admin/user-suspension";
import { createAdminContractReviews } from "@gigwura/server/admin/contract-reviews";
import { withAdmin } from "./context";
async function execute(
  scope: "super" | "support",
  run: (id: string) => Promise<unknown>,
) {
  try {
    await withAdmin(scope, run);
    revalidatePath("/admin", "layout");
    return { ok: true as const };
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
export async function changeUserSuspension(input: unknown) {
  return execute("super", (id) => createAdminUserSuspension()(id, input));
}
export async function completeSuspensionReview(input: unknown) {
  return execute("support", (id) =>
    createAdminContractReviews().complete(id, input),
  );
}
