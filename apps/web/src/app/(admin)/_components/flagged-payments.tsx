import Link from "next/link";
import { getTranslations, getFormatter } from "next-intl/server";
import {
  createAdminFlaggedPayments,
  flaggedQuery,
} from "@gigwura/server/admin/flagged-payments";
import { withAdmin } from "../../../server/admin/context";
import { AmountCell } from "./primitives";
import { QueueDrawer } from "./queue-drawer";
import { FlaggedAction } from "./flagged-action";
import { resolveFlaggedPayment } from "../../../server/admin/flagged-actions";
export async function FlaggedPayments({
  query,
}: {
  query: Record<string, string | undefined>;
}) {
  const t = await getTranslations(),
    fmt = await getFormatter(),
    parsed = flaggedQuery.safeParse(query);
  if (!parsed.success)
    return <p role="alert">{t("admin.operations.invalidQuery")}</p>;
  const q = parsed.data;
  const { rows, detail } = await withAdmin("finance", async (id) => {
    const ops = createAdminFlaggedPayments();
    return {
      rows: await ops.list(id, q),
      detail: q.id ? await ops.details(id, { id: q.id, kind: q.kind }) : null,
    };
  });
  const back = `/admin/payments?tab=flagged&page=${q.page}`;
  return (
    <>
      <h2>{t("admin.flagged.title")}</h2>
      <p>{t("admin.flagged.intro")}</p>
      {!rows.length ? (
        <p>{t("admin.flagged.empty")}</p>
      ) : (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("admin.operations.reference")}</th>
                <th>{t("admin.operations.reason")}</th>
                <th>{t("admin.flagged.amount")}</th>
                <th>{t("admin.flagged.created")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 25).map((row) => (
                <tr key={`${row.kind}:${row.id}`}>
                  <td>
                    <Link href={`${back}&id=${row.id}&kind=${row.kind}`}>
                      {row.reference}
                    </Link>
                  </td>
                  <td>{t(`admin.flagged.${row.reason}`)}</td>
                  <td>
                    <AmountCell amount={row.amount} />
                  </td>
                  <td>
                    {fmt.dateTime(new Date(row.createdAt), {
                      dateStyle: "medium",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav className="admin-tools" aria-label={t("admin.flagged.pages")}>
        {q.page > 1 && (
          <Link href={`/admin/payments?tab=flagged&page=${q.page - 1}`}>
            {t("admin.flagged.previous")}
          </Link>
        )}
        {rows.length > 25 && (
          <Link href={`/admin/payments?tab=flagged&page=${q.page + 1}`}>
            {t("admin.flagged.next")}
          </Link>
        )}
      </nav>
      {detail && (
        <QueueDrawer title={t("admin.flagged.title")} back={back}>
          <h2>{t(`admin.flagged.${detail.reason}`)}</h2>
          <p>{detail.reference}</p>
          <AmountCell amount={detail.amount} />
          {detail.resolved ? (
            <p>{t("admin.flagged.resolved")}</p>
          ) : (
            <FlaggedAction
              id={detail.id}
              kind={detail.kind}
              amount={detail.amount}
              action={resolveFlaggedPayment}
            />
          )}
        </QueueDrawer>
      )}
    </>
  );
}
