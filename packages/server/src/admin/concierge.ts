import "server-only";
import { z } from "zod";
import { eq, and, ilike, or, inArray } from "drizzle-orm";
import {
  getDatabase,
  conciergeRequests,
  freelancerProfiles,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { requireAdmin } from "./context";
import { adminAction } from "./action";
const selection = z
  .array(z.object({ freelancerId: z.uuid(), note: z.string().trim().max(500) }))
  .min(1)
  .max(3)
  .refine(
    (rows) => new Set(rows.map((row) => row.freelancerId)).size === rows.length,
  );
const contactSchema = z.object({
  name: z.string(),
  phone: z.string().optional(),
  phoneE164: z.string().optional(),
  email: z.string().optional(),
  prefers: z.enum(["whatsapp", "call", "email"]),
});
export interface ConciergeAdminAdapter {
  replace(
    tx: Transaction,
    adminId: string,
    id: string,
    items: z.infer<typeof selection>,
  ): Promise<unknown>;
  send(tx: Transaction, adminId: string, id: string): Promise<unknown>;
  assign(tx: Transaction, adminId: string, id: string): Promise<unknown>;
  hired(tx: Transaction, adminId: string, id: string): Promise<unknown>;
  close(tx: Transaction, adminId: string, id: string): Promise<unknown>;
}
export function createAdminConcierge(
  adapter?: ConciergeAdminAdapter,
  db: Database | Transaction = getDatabase(),
) {
  return {
    async detail(adminId: string, id: string) {
      await requireAdmin("support", adminId, db);
      z.uuid().parse(id);
      const [row] = await db
        .select()
        .from(conciergeRequests)
        .where(eq(conciergeRequests.id, id));
      if (!row) throw new DomainError("FORBIDDEN");
      const shortlist = z
        .array(
          z.object({ freelancerId: z.uuid(), note: z.string().optional() }),
        )
        .safeParse(row.shortlist);
      const selected = shortlist.success ? shortlist.data : [];
      const names = selected.length
        ? await db
            .select({ id: users.id, displayName: users.displayName })
            .from(users)
            .where(
              inArray(
                users.id,
                selected.map((item) => item.freelancerId),
              ),
            )
        : [];
      return {
        id: row.id,
        clientId: row.clientId,
        status: row.status,
        need: row.need,
        budgetHint: row.budgetHint,
        timelineHint: row.timelineHint,
        contact: contactSchema.parse(row.contact),
        shortlist: selected.map((item) => ({
          ...item,
          displayName: names.find((user) => user.id === item.freelancerId)
            ?.displayName,
        })),
        assignedTo: row.assignedTo,
        actionsAvailable: !!adapter,
      };
    },
    async candidates(adminId: string, query: string) {
      await requireAdmin("support", adminId, db);
      const term = `%${z
        .string()
        .trim()
        .max(100)
        .parse(query)
        .replace(/[\\%_]/g, "\\$&")}%`;
      return db
        .select({
          id: users.id,
          displayName: users.displayName,
          headline: freelancerProfiles.headline,
          handle: freelancerProfiles.handle,
        })
        .from(freelancerProfiles)
        .innerJoin(users, eq(users.id, freelancerProfiles.userId))
        .where(
          and(
            eq(users.status, "active"),
            eq(freelancerProfiles.published, true),
            eq(freelancerProfiles.applicationStatus, "approved"),
            or(
              ilike(users.displayName, term),
              ilike(freelancerProfiles.headline, term),
              ilike(freelancerProfiles.handle, term),
            ),
          ),
        )
        .orderBy(users.displayName, users.id)
        .limit(20);
    },
    change: adminAction(
      "support",
      z.discriminatedUnion("operation", [
        z.strictObject({
          id: z.uuid(),
          operation: z.literal("replace"),
          items: selection,
        }),
        z.strictObject({
          id: z.uuid(),
          operation: z.enum(["send", "assign", "hired", "close"]),
        }),
      ]),
      async (input, { tx, adminId }) => {
        if (!adapter) throw new DomainError("VALIDATION");
        const result =
          input.operation === "replace"
            ? await adapter.replace(tx, adminId, input.id, input.items)
            : await adapter[input.operation](tx, adminId, input.id);
        return {
          result,
          audit: {
            action: `admin.concierge.${input.operation}`,
            target: { table: "concierge_requests", id: input.id },
            after: { operation: input.operation },
          },
        };
      },
      { db },
    ),
  };
}
