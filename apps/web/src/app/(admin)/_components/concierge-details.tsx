import { getTranslations } from "next-intl/server";
import { createAdminConcierge } from "@gigwura/server/admin/concierge";
import { withAdmin } from "../../../server/admin/context";
import {
  changeConcierge,
  searchConciergeCandidates,
} from "../../../server/admin/actions";
import { ConciergePanel } from "./concierge-panel";
export async function ConciergeDetail({ id }: { id: string }) {
  const data = await withAdmin("support", (actor) =>
      createAdminConcierge().detail(actor, id),
    ),
    candidates = await searchConciergeCandidates(""),
    t = await getTranslations("admin.operations"),
    phone = data.contact.phone ?? data.contact.phoneE164;
  return (
    <div className="admin-detail">
      <h2>{data.contact.name}</h2>
      <p>{t(data.status)}</p>
      <p className="admin-prose">{data.need}</p>
      <dl>
        <dt>{t("budget")}</dt>
        <dd>{data.budgetHint ?? t("noValue")}</dd>
        <dt>{t("timeline")}</dt>
        <dd>{data.timelineHint ?? t("noValue")}</dd>
        <dt>{t("contactPreference")}</dt>
        <dd>{t(data.contact.prefers)}</dd>
      </dl>
      {phone && /^\+233\d{9}$/.test(phone) && (
        <a
          href={`https://wa.me/${phone.slice(1)}`}
          target="_blank"
          rel="noreferrer"
        >
          {t("whatsapp")}
        </a>
      )}
      {!data.clientId && (
        <a href={`/concierge/${data.id}`} target="_blank" rel="noreferrer">
          {t("claimLink")}
        </a>
      )}
      <ConciergePanel
        key={`${id}-${data.status}-${JSON.stringify(data.shortlist)}`}
        id={id}
        shortlist={data.shortlist}
        claimed={!!data.clientId}
        status={data.status}
        available={data.actionsAvailable}
        candidates={candidates}
        change={changeConcierge}
        search={searchConciergeCandidates}
      />
    </div>
  );
}
