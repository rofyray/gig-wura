import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { queryValues } from "@gigwura/server/admin/query";
import { auditQuerySchema, listAudit } from "@gigwura/server/admin/audit";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await getAdminContext("super");
  const q = queryValues(await searchParams);
  const parsed = auditQuerySchema.safeParse(q);
  const valid = parsed.success;
  const page = parsed.success ? parsed.data.page : 1;
  const rows = valid
    ? await withAdmin("super", (id) => listAudit(id, parsed.data))
    : [];
  const errors = await getTranslations("errors");
  const t = await getTranslations("admin.auditViewer");
  return (
    <>
      <h1>{t("title")}</h1>
      <form className="admin-tools">
        {["actor", "action", "target", "from", "to"].map((key) => (
          <label className="gw-field" key={key}>
            {t(key)}
            <input
              className="gw-input"
              name={key}
              defaultValue={q[key]}
              type={key === "from" || key === "to" ? "date" : "text"}
            />
          </label>
        ))}
        <button className="gw-button" data-tone="primary" type="submit">
          {t("filter")}
        </button>
      </form>
      {!valid && <p role="alert">{errors("validation")}</p>}
      <Link href="/admin/audit/export">{t("export")}</Link>
      {rows.slice(0, 50).map((row) => (
        <details key={row.id}>
          <summary>
            {row.createdAt.toISOString()} · {row.action} · {row.targetId}
          </summary>
          <p>{row.reason}</p>
          <pre>
            {JSON.stringify({ before: row.before, after: row.after }, null, 2)}
          </pre>
        </details>
      ))}
      <div className="admin-tools">
        {page > 1 && (
          <Link
            href={`/admin/audit?${new URLSearchParams({ ...q, page: String(page - 1) })}`}
          >
            {t("previous")}
          </Link>
        )}
        {rows.length > 50 && (
          <Link
            href={`/admin/audit?${new URLSearchParams({ ...q, page: String(page + 1) })}`}
          >
            {t("next")}
          </Link>
        )}
      </div>
    </>
  );
}
