import "server-only";
import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import {
  getDatabase,
  conciergeRequests,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { requireAdmin } from "./context";
import { adminAction } from "./action";
import {
  assignConcierge,
  replaceShortlist,
  sendShortlist,
  markConciergeHired,
  closeConcierge,
} from "../concierge/index";
import { searchFreelancers } from "../search/index";
import type { SearchInput } from "../search/input";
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
const conciergeAdapter: ConciergeAdminAdapter = {
  replace: (tx, adminId, id, items) => replaceShortlist(adminId, id, items, tx),
  send: (tx, adminId, id) => sendShortlist(adminId, id, tx),
  assign: (tx, adminId, id) => assignConcierge(adminId, id, adminId, tx),
  hired: (tx, adminId, id) => markConciergeHired(adminId, id, tx),
  close: (tx, adminId, id) => closeConcierge(adminId, id, tx),
};
export function createAdminConcierge(
  adapter: ConciergeAdminAdapter = conciergeAdapter,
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
    async candidates(adminId: string, query: string | SearchInput) {
      await requireAdmin("support", adminId, db);
      const result = await searchFreelancers(
        typeof query === "string" ? { q: query } : query,
        db,
      );
      return result.items.map((row) => ({
        id: row.id,
        displayName: row.name,
        headline: row.headline,
        handle: row.handle,
      }));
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
