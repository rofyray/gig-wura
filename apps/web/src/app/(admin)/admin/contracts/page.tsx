import Link from "next/link";
import { formatGHS } from "@gigwura/shared/money";
import { getTranslations, getFormatter } from "next-intl/server";
import {
  createAdminContracts,
  contractSearchSchema,
} from "@gigwura/server/admin/contracts";
import { queryValues } from "@gigwura/server/admin/query";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
import { AmountCell } from "../../_components/primitives";
export default async function ContractLookup({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await getAdminContext("support");
  const raw = queryValues(await searchParams),
    parsed = contractSearchSchema.safeParse(raw),
    t = await getTranslations(),
    f = await getFormatter();
  if (!parsed.success)
    return <p role="alert">{t("admin.operations.invalidQuery")}</p>;
  const q = parsed.data,
    rows = await withAdmin("support", (id) =>
      createAdminContracts().search(id, q),
    ),
    detail = q.id
      ? await withAdmin("support", (id) =>
          createAdminContracts().detail(id, {
            id: q.id,
            messagePage: q.messagePage,
          }),
        )
      : null;
  return (
    <>
      <h1>{t("admin.operations.lookup")}</h1>
      <form method="get" className="admin-tools">
        <label className="gw-field">
          {t("admin.operations.lookupHint")}
          <input className="gw-input" name="query" defaultValue={q.query} />
        </label>
        <button className="gw-button">{t("admin.operations.search")}</button>
      </form>
      <ul>
        {rows.slice(0, 25).map((row) => (
          <li key={row.id}>
            <Link
              href={`/admin/contracts?${new URLSearchParams({ query: q.query, id: row.id })}`}
            >
              {row.title}
            </Link>{" "}
            · {t(`status.contract.${row.state}`)}
          </li>
        ))}
      </ul>
      {q.query && !rows.length && <p>{t("admin.operations.noResults")}</p>}
      {rows.length > 25 && (
        <Link
          href={`/admin/contracts?${new URLSearchParams({ query: q.query, page: String(q.page + 1) })}`}
        >
          {t("admin.primitives.next")}
        </Link>
      )}
      {q.page > 1 && (
        <Link
          href={`/admin/contracts?${new URLSearchParams({ query: q.query, page: String(q.page - 1) })}`}
        >
          {t("admin.primitives.previous")}
        </Link>
      )}
      {detail && (
        <div className="admin-detail">
          <h2>{detail.contract.title}</h2>
          <p>{detail.contract.description}</p>
          <p>{t(`status.contract.${detail.contract.state}`)}</p>
          <h3>{t("admin.operations.milestones")}</h3>
          {detail.milestones.map((row) => (
            <article key={row.id}>
              <h4>{row.title}</h4>
              <p>{t(`status.milestone.${row.state}`)}</p>
              <AmountCell amount={row.amountPesewas} />
            </article>
          ))}
          <h3>{t("admin.nav.payments")}</h3>
          {detail.payments.map((row) => (
            <p key={row.id}>
              {row.reference} · {t(`status.payment.${row.status}`)} ·{" "}
              <AmountCell amount={row.amountPesewas} />
            </p>
          ))}
          <h3>{t("admin.operations.ledger")}</h3>
          <div className="gw-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t("admin.operations.account")}</th>
                  <th>{t("admin.operations.debit")}</th>
                  <th>{t("admin.operations.credit")}</th>
                </tr>
              </thead>
              <tbody>
                {detail.ledger.map((row) => (
                  <tr key={row.id}>
                    <td>{row.accountId}</td>
                    <td>
                      <AmountCell amount={row.debit} />
                    </td>
                    <td>
                      <AmountCell amount={row.credit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3>{t("admin.operations.conversation")}</h3>
          {detail.messages.map((row) => (
            <article key={row.id}>
              <strong>{row.sender ?? t("admin.shell.title")}</strong>
              <time dateTime={row.createdAt.toISOString()}>
                {" "}
                ·{" "}
                {f.dateTime(row.createdAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
              <p className="admin-prose">{row.body}</p>
            </article>
          ))}
          {detail.hasMoreMessages && (
            <Link
              href={`/admin/contracts?${new URLSearchParams({ query: q.query, id: q.id!, messagePage: String(q.messagePage + 1) })}`}
            >
              {t("admin.primitives.next")}
            </Link>
          )}
          {q.messagePage > 1 && (
            <Link
              href={`/admin/contracts?${new URLSearchParams({ query: q.query, id: q.id!, messagePage: String(q.messagePage - 1) })}`}
            >
              {t("admin.primitives.previous")}
            </Link>
          )}
          <h3>{t("admin.operations.activity")}</h3>
          {detail.activity.map((row) => (
            <p key={row.id}>
              {t.has(`activity.${row.type}`)
                ? t(`activity.${row.type}`, {
                    actor: row.actorName ?? "—",
                    title: row.title ?? "—",
                    name: row.name ?? row.actorName ?? "—",
                    amount:
                      row.amount === undefined ? "—" : formatGHS(row.amount),
                    date: "—",
                  })
                : t("admin.operations.activity")}{" "}
              ·{" "}
              {f.dateTime(row.createdAt, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
