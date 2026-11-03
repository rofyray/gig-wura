"use server";
import { revalidatePath } from "next/cache";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
import { createAdminFlaggedPayments } from "@gigwura/server/admin/flagged-payments";
import { withAdmin } from "./context";
import { configurePayments } from "../payments/configure";
export async function resolveFlaggedPayment(input: unknown) {
  try {
    configurePayments();
    const data = await withAdmin("finance", (id) =>
      createAdminFlaggedPayments().resolve(id, input),
    );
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
