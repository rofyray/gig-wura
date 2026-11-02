import "server-only";
import { and, desc, eq, getTableColumns, lt, or, sql } from "drizzle-orm";
import {
  conversations,
  messageReads,
  messages,
  getDatabase,
  type Database,
} from "@gigwura/db";
import { z } from "zod";
import { requireParticipant } from "./conversations";
export const inboxCursorSchema = z.strictObject({
  updatedAt: z.iso.datetime(),
  id: z.uuid(),
});
export async function markRead(
  userId: string,
  conversationId: string,
  db: Database = getDatabase(),
) {
  return db.transaction(async (tx) => {
    await requireParticipant(tx, userId, conversationId, true);
    const now = new Date();
    await tx
      .insert(messageReads)
      .values({ conversationId, userId, lastReadAt: now })
      .onConflictDoUpdate({
        target: [messageReads.conversationId, messageReads.userId],
        set: { lastReadAt: now },
      });
    await tx
      .update(conversations)
      .set({
        unread: sql`jsonb_set(${conversations.unread}, ARRAY[${userId}]::text[], '0'::jsonb)`,
      })
      .where(eq(conversations.id, conversationId));
  });
}
export async function listConversations(
  userId: string,
  cursor?: z.infer<typeof inboxCursorSchema>,
  db: Database = getDatabase(),
) {
  const value = cursor ? inboxCursorSchema.parse(cursor) : undefined;
  const rows = await db
    .select({
      conversation: getTableColumns(conversations),
      cursorAt: sql<string>`to_char(${conversations.updatedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    })
    .from(conversations)
    .where(
      and(
        or(eq(conversations.userA, userId), eq(conversations.userB, userId)),
        value
          ? or(
              sql`${conversations.updatedAt} < ${value.updatedAt}::timestamptz`,
              and(
                sql`${conversations.updatedAt} = ${value.updatedAt}::timestamptz`,
                lt(conversations.id, value.id),
              ),
            )
          : undefined,
      ),
    )
    .orderBy(desc(conversations.updatedAt), desc(conversations.id))
    .limit(26);
  const page = rows.slice(0, 25),
    items = page.map((row) => row.conversation),
    last = page.at(-1);
  return {
    items,
    nextCursor:
      rows.length > 25 && last
        ? { updatedAt: last.cursorAt, id: last.conversation.id }
        : null,
  };
}
export async function unreadTotal(
  userId: string,
  db: Database = getDatabase(),
) {
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(coalesce((${conversations.unread}->>${userId})::int,0)),0)::int`,
    })
    .from(conversations)
    .where(
      or(eq(conversations.userA, userId), eq(conversations.userB, userId)),
    );
  return row?.total ?? 0;
}
export async function listMessages(
  userId: string,
  conversationId: string,
  db: Database = getDatabase(),
) {
  await requireParticipant(db, userId, conversationId);
  return (
    await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(50)
  ).reverse();
}
