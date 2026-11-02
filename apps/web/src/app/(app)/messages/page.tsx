import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { conversations, users, getDatabase } from "@gigwura/db";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/session";
import { WorkroomShell } from "@/components/workroom/shell";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cursor?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const t = await getTranslations(),
    query = await searchParams,
    q = (query.q ?? "").slice(0, 80),
    cursor = z.uuid().safeParse(query.cursor);
  const rows = await getDatabase()
    .select({ conversation: conversations, name: users.displayName })
    .from(conversations)
    .innerJoin(
      users,
      or(
        and(
          eq(conversations.userA, user.id),
          eq(users.id, conversations.userB),
        ),
        and(
          eq(conversations.userB, user.id),
          eq(users.id, conversations.userA),
        ),
      ),
    )
    .where(
      and(
        q
          ? ilike(users.displayName, `%${q.replace(/[\\%_]/g, "\\$&")}%`)
          : undefined,
        cursor.success
          ? sql`(${conversations.updatedAt},${conversations.id}) < (select updated_at,id from conversations where id=${cursor.data} and (user_a=${user.id} or user_b=${user.id}))`
          : undefined,
      ),
    )
    .orderBy(desc(conversations.updatedAt), desc(conversations.id))
    .limit(26);
  return (
    <WorkroomShell>
      <h1>{t("messages.title")}</h1>
      <form>
        <label>
          {t("messages.search")}
          <input name="q" defaultValue={q} />
        </label>
        <button type="submit">{t("common.action.submit")}</button>
      </form>
      {!rows.length && (
        <p className="workroom-empty">{t("messages.empty.body")}</p>
      )}
      {rows.slice(0, 25).map(({ conversation: c, name }) => {
        const last = z
            .object({ body: z.string().optional() })
            .safeParse(c.lastMessage),
          unread = z.record(z.string(), z.number()).safeParse(c.unread);
        return (
          <Link
            className="workroom-notification"
            key={c.id}
            href={`/messages/${c.id}`}
          >
            <div className="workroom-row">
              <strong>{name}</strong>
              <span>{unread.success ? unread.data[user.id] || "" : ""}</span>
            </div>
            <p>{last.success ? last.data.body : ""}</p>
          </Link>
        );
      })}
      {rows.length > 25 && (
        <Link
          className="workroom-button"
          href={`/messages?cursor=${rows[24]!.conversation.id}&q=${encodeURIComponent(q)}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
    </WorkroomShell>
  );
}
