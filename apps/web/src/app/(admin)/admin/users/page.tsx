import Link from "next/link";
import { z } from "zod";
import { getTranslations } from "next-intl/server";
import {
  createAdminUsers,
  userSearchSchema,
} from "@gigwura/server/admin/users";
import { queryValues } from "@gigwura/server/admin/query";
import {
  user_status,
  user_mode,
  kyc_status,
  application_status,
  badge_type,
} from "@gigwura/shared/enums";
import { formatGHS } from "@gigwura/shared/money";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
import { addAdminNote } from "../../../../server/admin/actions";
import { changeUserSuspension } from "../../../../server/admin/suspension-actions";
import { UserSuspensionForm } from "../../_components/user-suspension-form";
import { NoteForm } from "../../_components/note-form";
export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getAdminContext("support");
  const q = queryValues(await searchParams),
    parsed = userSearchSchema.safeParse(q);
  const t = await getTranslations("admin.userManager"),
    copy = await getTranslations();
  const validId = q.id === undefined || z.uuid().safeParse(q.id).success;
  const results = parsed.success
    ? await withAdmin("support", (id) =>
        createAdminUsers().search(id, parsed.data),
      )
    : [];
  const detail =
    q.id && validId
      ? await withAdmin("support", (id) => createAdminUsers().detail(id, q.id!))
      : null;
  const page = parsed.success ? parsed.data.page : 1;
  const href = (patch: Record<string, string>) =>
    `/admin/users?${new URLSearchParams({ ...q, ...patch })}`;
  const badges = z
    .array(z.object({ type: z.enum(badge_type) }))
    .safeParse(detail?.profile?.badges);
  return (
    <>
      <h1>{t("title")}</h1>
      <form className="admin-tools">
        <label className="gw-field">
          {t("search")}
          <input className="gw-input" name="query" defaultValue={q.query} />
        </label>
        <label className="gw-field">
          {t("status")}
          <select className="gw-input" name="status" defaultValue={q.status}>
            <option value="">{t("all")}</option>
            {user_status.map((v) => (
              <option key={v} value={v}>
                {t(`userStatus.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="gw-field">
          {t("mode")}
          <select className="gw-input" name="mode" defaultValue={q.mode}>
            <option value="">{t("any")}</option>
            {user_mode.map((v) => (
              <option key={v} value={v}>
                {t(`modes.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="gw-field">
          {t("kyc")}
          <select className="gw-input" name="kyc" defaultValue={q.kyc}>
            <option value="">{t("any")}</option>
            {kyc_status.map((v) => (
              <option key={v} value={v}>
                {copy(`status.kyc.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="gw-field">
          {t("application")}
          <select
            className="gw-input"
            name="application"
            defaultValue={q.application}
          >
            <option value="">{t("any")}</option>
            {application_status.map((v) => (
              <option key={v} value={v}>
                {copy(`status.application.${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-checkbox">
          <input
            type="checkbox"
            name="flagged"
            defaultChecked={q.flagged === "on" || q.flagged === "true"}
          />
          {t("flagged")}
        </label>
        <button className="gw-button" data-tone="primary" type="submit">
          {t("search")}
        </button>
      </form>
      {(!parsed.success || !validId) && (
        <p role="alert">{copy("errors.validation")}</p>
      )}
      <table>
        <caption>{t("results")}</caption>
        <thead>
          <tr>
            <th>{t("name")}</th>
            <th>{t("status")}</th>
            <th>{t("kyc")}</th>
            <th>{t("application")}</th>
          </tr>
        </thead>
        <tbody>
          {results.slice(0, 25).map((row) => (
            <tr key={row.id}>
              <td>
                <Link href={href({ id: row.id })}>{row.displayName}</Link>
              </td>
              <td>{t(`userStatus.${row.status}`)}</td>
              <td>{copy(`status.kyc.${row.kyc ?? "none"}`)}</td>
              <td>
                {row.application
                  ? copy(`status.application.${row.application}`)
                  : t("none")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="admin-tools">
        {page > 1 && (
          <Link href={href({ page: String(page - 1) })}>{t("previous")}</Link>
        )}
        {results.length > 25 && (
          <Link href={href({ page: String(page + 1) })}>{t("next")}</Link>
        )}
      </div>
      {detail && (
        <section className="admin-stack">
          <h2>{detail.profile?.displayName}</h2>
          <dl>
            <dt>{t("status")}</dt>
            <dd>
              {detail.profile
                ? t(`userStatus.${detail.profile.status}`)
                : t("unknown")}
            </dd>
            <dt>{t("mode")}</dt>
            <dd>
              {[
                detail.profile?.isClient ? t("modes.client") : null,
                detail.profile?.isFreelancer ? t("modes.freelancer") : null,
              ]
                .filter(Boolean)
                .join(", ") || t("none")}
            </dd>
            <dt>{t("handle")}</dt>
            <dd>{detail.profile?.handle ?? t("none")}</dd>
            <dt>{t("kyc")}</dt>
            <dd>
              {copy(
                `status.kyc.${detail.identity?.status ?? detail.profile?.kyc ?? "none"}`,
              )}
            </dd>
            <dt>{t("maskedId")}</dt>
            <dd>{detail.identity?.maskedIdNumber ?? t("none")}</dd>
            <dt>{t("badges")}</dt>
            <dd>
              {badges.success && badges.data.length
                ? badges.data
                    .map((b) => copy(`common.badge.${b.type}`))
                    .join(", ")
                : t("none")}
            </dd>
          </dl>
          <h2>{t("contracts")}</h2>
          <ul>
            {detail.contracts.map((row) => (
              <li key={row.id}>
                {row.title} · {copy(`status.contract.${row.state}`)}
              </li>
            ))}
          </ul>
          <h2>{t("wallet")}</h2>
          <ul>
            {detail.wallet.map((row) => (
              <li key={row.id}>
                {row.id.endsWith(":available")
                  ? copy("wallet.available.label")
                  : row.id.endsWith(":clearing")
                    ? copy("wallet.clearing.label")
                    : t("inTransit")}{" "}
                · {formatGHS(row.balancePesewas)}
              </li>
            ))}
          </ul>
          <h2>{t("payouts")}</h2>
          <table>
            <thead>
              <tr>
                <th>{t("amount")}</th>
                <th>{t("status")}</th>
                <th>{t("account")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.payouts.map((row) => (
                <tr key={row.id}>
                  <td>{formatGHS(row.amountPesewas)}</td>
                  <td>{copy(`status.payout.${row.status}`)}</td>
                  <td>{row.accountMasked ?? t("none")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>{t("reports")}</h2>
          <ul>
            {detail.reports.map((row) => (
              <li key={row.id}>{t(`reportStatus.${row.status}`)}</li>
            ))}
          </ul>
          <h2>{t("safety")}</h2>
          <table>
            <thead>
              <tr>
                <th>{t("type")}</th>
                <th>{t("count")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.safety.map((row) => (
                <tr key={row.type}>
                  <td>
                    {t.has(`events.${row.type}`)
                      ? t(`events.${row.type}`)
                      : t("unknown")}
                  </td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>{t("notes")}</h2>
          {detail.notes.map((note) => (
            <p key={note.id}>{note.body}</p>
          ))}
          <NoteForm userId={q.id!} action={addAdminNote} />
          {actor.scopes.includes("super") &&
            q.id !== actor.adminId &&
            detail.profile &&
            ["active", "suspended"].includes(detail.profile.status) && (
              <UserSuspensionForm
                userId={q.id!}
                suspended={detail.profile.status === "suspended"}
                action={changeUserSuspension}
              />
            )}
        </section>
      )}
    </>
  );
}
