import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSessionUser } from "@/server/auth/session";
import { listMyContracts } from "@gigwura/server/contracts/index";
import { formatGHS } from "@gigwura/shared/money";
import { WorkroomShell } from "@/components/workroom/shell";
import { z } from "zod";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const t = await getTranslations(),
    query = await searchParams,
    cursor = z.uuid().safeParse(query.cursor),
    page = await listMyContracts(
      user.id,
      cursor.success ? { cursor: cursor.data } : {},
    );
  return (
    <WorkroomShell>
      <h1>{t("contracts.list.title")}</h1>
      {page.items.length === 0 && (
        <p className="workroom-empty">{t("contracts.list.empty")}</p>
      )}
      {page.items.map((c) => (
        <article className="workroom-panel" key={c.id}>
          <div className="workroom-row">
            <h2>
              <Link href={`/workroom/${c.id}`}>{c.title}</Link>
            </h2>
            <span>{t(`status.contract.${c.state}`)}</span>
          </div>
          <p>{formatGHS(c.valuePesewas)}</p>
        </article>
      ))}
      {page.nextCursor && (
        <Link
          className="workroom-button"
          href={`/workroom?cursor=${page.nextCursor}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
    </WorkroomShell>
  );
}
