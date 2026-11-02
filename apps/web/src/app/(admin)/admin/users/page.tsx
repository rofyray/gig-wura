import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { createAdminUsers } from "@gigwura/server/admin/users";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
import { addAdminNote } from "../../../../server/admin/actions";
import { JsonEditor } from "../../_components/json-editor";
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await getAdminContext("support");
  const q = await searchParams;
  const t = await getTranslations("admin.userManager");
  const page = Math.max(1, Number(q.page) || 1);
  const results = await withAdmin("support", (id) =>
    createAdminUsers().search(id, {
      query: q.query ?? "",
      page,
      ...(q.status ? { status: q.status } : {}),
      ...(q.mode ? { mode: q.mode } : {}),
      ...(q.kyc ? { kyc: q.kyc } : {}),
      ...(q.application ? { application: q.application } : {}),
      ...(q.flagged ? { flagged: true } : {}),
    }),
  );
  const detail = q.id
    ? await withAdmin("support", (id) => createAdminUsers().detail(id, q.id!))
    : null;
  return (
    <>
      <h1>{t("title")}</h1>
      <form className="admin-tools">
        <label>
          {t("search")}
          <input name="query" defaultValue={q.query} />
        </label>
        <label>
          {t("status")}
          <select name="status" defaultValue={q.status}>
            <option value="">{t("all")}</option>
            {["active", "suspended", "deleted"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button type="submit">{t("search")}</button>
      </form>
      <table>
        <caption>{t("results")}</caption>
        <thead>
          <tr>
            <th>{t("name")}</th>
            <th>{t("status")}</th>
            <th>{t("kyc")}</th>
          </tr>
        </thead>
        <tbody>
          {results.slice(0, 25).map((row) => (
            <tr key={row.id}>
              <td>
                <Link href={`/admin/users?id=${row.id}`}>
                  {row.displayName}
                </Link>
              </td>
              <td>{row.status}</td>
              <td>{row.kyc}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-tools">
        {page > 1 && (
          <Link
            href={`/admin/users?${new URLSearchParams({ ...q, page: String(page - 1) })}`}
          >
            {t("previous")}
          </Link>
        )}
        {results.length > 25 && (
          <Link
            href={`/admin/users?${new URLSearchParams({ ...q, page: String(page + 1) })}`}
          >
            {t("next")}
          </Link>
        )}
      </div>
      {detail && (
        <section>
          <h2>{detail.profile?.displayName}</h2>
          <pre>
            {JSON.stringify(
              {
                profile: detail.profile,
                identity: detail.identity,
                contracts: detail.contracts,
                wallet: detail.wallet,
                payouts: detail.payouts,
                reports: detail.reports,
              },
              null,
              2,
            )}
          </pre>
          <h2>{t("safety")}</h2>
          <pre>{JSON.stringify(detail.safety, null, 2)}</pre>
          <h2>{t("notes")}</h2>
          {detail.notes.map((note) => (
            <p key={note.id}>{note.body}</p>
          ))}
          <JsonEditor
            initial={{ userId: q.id, body: "" }}
            action={addAdminNote}
          />
          <p>{t("suspensionPending")}</p>
        </section>
      )}
    </>
  );
}
