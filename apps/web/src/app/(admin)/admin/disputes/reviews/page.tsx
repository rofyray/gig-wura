import Link from "next/link";
import { getTranslations, getFormatter } from "next-intl/server";
import {
  createAdminContractReviews,
  contractReviewQuery,
} from "@gigwura/server/admin/contract-reviews";
import { withAdmin, getAdminContext } from "@/server/admin/context";
import { completeSuspensionReview } from "@/server/admin/suspension-actions";
import { ContractReviewForm } from "../../../_components/contract-review-form";
export default async function ContractReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await getAdminContext("support");
  const raw = await searchParams,
    query = contractReviewQuery.safeParse(raw);
  const t = await getTranslations("admin.contractReviews"),
    copy = await getTranslations(),
    f = await getFormatter();
  const rows = query.success
    ? await withAdmin("support", (id) =>
        createAdminContractReviews().list(id, query.data),
      )
    : [];
  return (
    <>
      <h1>{t("title")}</h1>
      <Link href="/admin/disputes">{t("back")}</Link>
      <p>{t("intro")}</p>
      {!query.success ? (
        <p role="alert">{copy("admin.operations.invalidQuery")}</p>
      ) : (
        <>
          {!rows.length && <p>{t("empty")}</p>}
          <div className="admin-stack">
            {rows.slice(0, 25).map((row) => (
              <article key={row.id} className="admin-detail">
                <h2>{row.title}</h2>
                <dl>
                  <dt>{copy("admin.operations.status")}</dt>
                  <dd>{copy(`status.contract.${row.state}`)}</dd>
                  <dt>{t("account")}</dt>
                  <dd>
                    {row.displayName} ·{" "}
                    {copy(`admin.userManager.userStatus.${row.userStatus}`)}
                  </dd>
                  <dt>{t("created")}</dt>
                  <dd>
                    <time dateTime={new Date(row.createdAt).toISOString()}>
                      {f.dateTime(new Date(row.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Africa/Accra",
                      })}
                    </time>
                  </dd>
                </dl>
                <div className="admin-tools">
                  <Link href={`/admin/contracts?id=${row.contractId}`}>
                    {t("openContract")}
                  </Link>
                  <Link href={`/admin/users?id=${row.userId}`}>
                    {t("openAccount")}
                  </Link>
                </div>
                <ContractReviewForm
                  id={row.id}
                  action={completeSuspensionReview}
                />
              </article>
            ))}
          </div>
          <nav
            className="admin-tools"
            aria-label={copy("admin.operations.title")}
          >
            {query.data.page > 1 && (
              <Link href={`?page=${query.data.page - 1}`}>
                {copy("admin.userManager.previous")}
              </Link>
            )}
            {rows.length > 25 && (
              <Link href={`?page=${query.data.page + 1}`}>
                {copy("admin.userManager.next")}
              </Link>
            )}
          </nav>
        </>
      )}
    </>
  );
}
