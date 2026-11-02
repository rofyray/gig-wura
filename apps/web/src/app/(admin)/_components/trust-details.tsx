import { getTranslations, getFormatter } from "next-intl/server";
import Link from "next/link";
import { z } from "zod";
import { formatGHS } from "@gigwura/shared/money";
import { createAdminTrust } from "@gigwura/server/admin/trust";
import { withAdmin } from "../../../server/admin/context";
import { AmountCell } from "./primitives";
import { DisputePreview } from "./dispute-preview";
export async function ReportDetail({ id }: { id: string }) {
  const row = await withAdmin(["support", "moderation"], (actor) =>
      createAdminTrust().report(actor, { id }),
    ),
    t = await getTranslations(),
    f = await getFormatter();
  return (
    <div className="admin-detail">
      <h2>{t("admin.operations.reportTarget")}</h2>
      <p>{row.targetId}</p>
      {row.preview && (
        <article>
          <h3>{row.preview.title}</h3>
          <p className="admin-prose">{row.preview.body}</p>
        </article>
      )}
      {row.reports.map((report) => (
        <article key={report.id}>
          <h3>
            {t.has(`report.reason.${report.reasonCode}`)
              ? t(`report.reason.${report.reasonCode}`)
              : t("admin.operations.reportReason")}
          </h3>
          <p className="admin-prose">{report.details}</p>
          <time dateTime={report.createdAt.toISOString()}>
            {f.dateTime(report.createdAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
        </article>
      ))}
      {row.context.length > 0 && (
        <section>
          <h3>{t("admin.operations.conversation")}</h3>
          {row.context.map((message) => (
            <blockquote key={message.id}>
              <p>{message.body ?? t("admin.operations.systemMessage")}</p>
              <time dateTime={message.createdAt.toISOString()}>
                {f.dateTime(message.createdAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </blockquote>
          ))}
        </section>
      )}
      <p>{t("admin.operations.unavailable")}</p>
    </div>
  );
}
export async function DisputeDetail({
  id,
  messagePage,
}: {
  id: string;
  messagePage: number;
}) {
  const row = await withAdmin("support", (actor) =>
      createAdminTrust().dispute(actor, id, messagePage),
    ),
    t = await getTranslations(),
    f = await getFormatter(),
    response = z
      .object({ statement: z.string().optional() })
      .safeParse(row.response);
  return (
    <div className="admin-detail">
      <h2>{row.title}</h2>
      <Link
        href={`/admin/contracts?query=${row.contractId}&id=${row.contractId}`}
      >
        {t("admin.operations.openContract")}
      </Link>
      <p>{row.milestoneTitle}</p>
      <AmountCell amount={row.amountPesewas} />
      <h3>{t("admin.operations.statement")}</h3>
      <p className="admin-prose">{row.statement}</p>
      <h3>{t("admin.operations.response")}</h3>
      <p className="admin-prose">
        {response.success && response.data.statement
          ? response.data.statement
          : t("admin.operations.noResponse")}
      </p>
      <h3>{t("admin.operations.deliveries")}</h3>
      {row.deliveries.map((delivery) => (
        <article key={delivery.id}>
          <p>{delivery.message}</p>
          {Array.isArray(delivery.attachments) &&
            delivery.attachments.map((_, index) => (
              <p key={index}>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={`/admin/disputes/evidence?id=${id}&delivery=${delivery.id}&index=${index}`}
                >
                  {t("admin.operations.evidenceFile")} {index + 1}
                </a>
              </p>
            ))}
        </article>
      ))}
      <h3>{t("admin.operations.conversation")}</h3>
      {row.messages.map((message) => (
        <article key={message.id}>
          <time dateTime={message.createdAt.toISOString()}>
            {f.dateTime(message.createdAt, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
          <p>{message.body ?? t("admin.operations.systemMessage")}</p>
        </article>
      ))}
      {row.hasMoreMessages && (
        <Link href={`/admin/disputes?id=${id}&messagePage=${messagePage + 1}`}>
          {t("admin.primitives.next")}
        </Link>
      )}
      {messagePage > 1 && (
        <Link href={`/admin/disputes?id=${id}&messagePage=${messagePage - 1}`}>
          {t("admin.primitives.previous")}
        </Link>
      )}
      <h3>{t("admin.operations.activity")}</h3>
      {row.activity.map((event) => (
        <p key={event.id}>
          {t.has(`activity.${event.type}`)
            ? t(`activity.${event.type}`, {
                actor: event.actorName ?? "—",
                title: event.title ?? "—",
                name: event.name ?? event.actorName ?? "—",
                amount:
                  event.amount === undefined ? "—" : formatGHS(event.amount),
                date: "—",
              })
            : t("admin.operations.activity")}{" "}
          ·{" "}
          {f.dateTime(event.createdAt, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </p>
      ))}
      <DisputePreview amount={row.amountPesewas} feeBps={row.platformFeeBps} />
    </div>
  );
}
