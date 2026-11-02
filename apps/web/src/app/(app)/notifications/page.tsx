import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDatabase, notifications } from "@gigwura/db";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/session";
import { WorkroomShell } from "@/components/workroom/shell";
import { NotificationList } from "@/components/notifications/notifications";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const t = await getTranslations(),
    cursor = z.uuid().safeParse((await searchParams).cursor),
    rows = await getDatabase()
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, user.id),
          cursor.success
            ? sql`(${notifications.createdAt},${notifications.id}) < (select created_at,id from notifications where id=${cursor.data} and user_id=${user.id})`
            : undefined,
        ),
      )
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(26);
  return (
    <WorkroomShell>
      <div className="workroom-row">
        <h1>{t("notif.list.title")}</h1>
      </div>
      <Link href="/settings/notifications">
        {t("settings.notifications.label")}
      </Link>
      <NotificationList initial={rows.slice(0, 25)} />
      {rows.length > 25 && (
        <Link href={`/notifications?cursor=${rows[24]!.id}`}>
          {t("common.action.showMore")}
        </Link>
      )}
    </WorkroomShell>
  );
}
