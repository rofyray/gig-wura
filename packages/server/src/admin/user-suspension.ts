import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import {
  users,
  getDatabase,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { suspensionReasons } from "@gigwura/shared/trust/reasons";
import { suspendUserInTx, unsuspendUserInTx } from "../trust/index";
import { adminAction } from "./action";
const inputSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    userId: z.uuid(),
    operation: z.literal("suspend"),
    reasonCode: z.enum(suspensionReasons),
    reason: z.string().trim().min(20).max(2000),
    confirmed: z.literal(true),
  }),
  z.strictObject({
    userId: z.uuid(),
    operation: z.literal("restore"),
    reason: z.string().trim().min(20).max(2000),
    confirmed: z.literal(true),
  }),
]);
export function createAdminUserSuspension(
  db: Database | Transaction = getDatabase(),
) {
  return adminAction(
    "super",
    inputSchema,
    async (input, { tx, adminId }) => {
      if (input.userId === adminId) throw new DomainError("FORBIDDEN");
      const [before] = await tx
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, input.userId))
        .for("update");
      if (!before) throw new DomainError("FORBIDDEN");
      if (
        before.status !==
        (input.operation === "suspend" ? "active" : "suspended")
      )
        throw new DomainError("ILLEGAL_TRANSITION");
      if (input.operation === "suspend")
        await suspendUserInTx(tx, adminId, input.userId, {
          reasonCode: input.reasonCode,
          message: input.reason,
        });
      else await unsuspendUserInTx(tx, adminId, input.userId);
      const status = input.operation === "suspend" ? "suspended" : "active";
      return {
        result: { userId: input.userId, status },
        audit: {
          action: `admin.user.${input.operation}`,
          target: { table: "users", id: input.userId },
          before,
          after: { status },
        },
      };
    },
    { db, requireReason: true },
  );
}
