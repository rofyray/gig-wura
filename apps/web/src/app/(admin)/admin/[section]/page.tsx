import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  createAdminQueues,
  queueQuerySchema,
  queueScope,
  type QueueKind,
} from "@gigwura/server/admin/queues";
import { queryValues } from "@gigwura/server/admin/query";
import { getAdminContext, withAdmin } from "../../../../server/admin/context";
import { QueueTable } from "../../_components/queue-table";
import { QueueDrawer } from "../../_components/queue-drawer";
import {
  ApplicationDetail,
  VerificationDetail,
  ServiceDetail,
  JobDetail,
} from "../../_components/review-details";
import {
  PayoutDetail,
  RefundDetail,
  UserHolds,
  HealthPanel,
} from "../../_components/payment-details";
import { ConciergeDetail } from "../../_components/concierge-details";
import { ReportDetail, DisputeDetail } from "../../_components/trust-details";
import { FlaggedPayments } from "../../_components/flagged-payments";
const sections: Record<string, { kinds: QueueKind[]; status: string[] }> = {
  applications: { kinds: ["applications"], status: ["application"] },
  verification: {
    kinds: ["kyc", "credentials"],
    status: ["kyc", "credential"],
  },
  moderation: { kinds: ["services", "jobs"], status: ["service", "job"] },
  payments: { kinds: ["payouts", "refunds"], status: ["payout", "refund"] },
  concierge: { kinds: ["concierge"], status: ["concierge"] },
  reports: { kinds: ["reports"], status: ["report"] },
  disputes: { kinds: ["disputes"], status: ["dispute"] },
};
export default async function OperationalQueue({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params,
    definition = sections[section];
  if (!definition) notFound();
  const raw = queryValues(await searchParams),
    kind = definition.kinds.find((k) => k === raw.tab) ?? definition.kinds[0]!,
    actor = await getAdminContext(queueScope[kind]),
    t = await getTranslations(),
    parsed = queueQuerySchema.safeParse(raw);
  if (!parsed.success)
    return (
      <>
        <h1>{t(`admin.nav.${section}`)}</h1>
        <p role="alert">{t("admin.operations.invalidQuery")}</p>
        <Link href={`/admin/${section}`}>{t("admin.operations.filter")}</Link>
      </>
    );
  if (
    section === "payments" &&
    ["holds", "health", "reconcile", "flagged"].includes(raw.tab ?? "")
  )
    return (
      <>
        <h1>{t("admin.nav.payments")}</h1>
        <PaymentTabs current={raw.tab!} />
        {raw.tab === "flagged" ? (
          <FlaggedPayments query={raw} />
        ) : raw.tab === "holds" ? (
          <UserHolds />
        ) : (
          <HealthPanel reconcile={raw.tab === "reconcile"} />
        )}
      </>
    );
  const query = parsed.data,
    rows = await withAdmin(queueScope[kind], (id) =>
      createAdminQueues().list(id, kind, query),
    ),
    pathname = `/admin/${section}`,
    back = `${pathname}?${new URLSearchParams(Object.fromEntries(Object.entries(raw).filter(([key]) => key !== "id")))}`;
  return (
    <>
      <h1>{t(`admin.nav.${section}`)}</h1>
      {section === "disputes" && (
        <Link href="/admin/disputes/reviews">
          {t("admin.contractReviews.title")}
        </Link>
      )}
      {section === "payments" ? (
        <PaymentTabs current={kind} />
      ) : (
        definition.kinds.length > 1 && (
          <div className="admin-tabs" aria-label={t("admin.operations.title")}>
            {definition.kinds.map((tab) => (
              <Link
                key={tab}
                aria-current={kind === tab ? "page" : undefined}
                href={`${pathname}?tab=${tab}`}
              >
                {t(`admin.operations.${tab}`)}
              </Link>
            ))}
          </div>
        )
      )}
      {kind === "concierge" && (
        <form className="admin-tools" method="get">
          <label className="gw-field">
            {t("admin.operations.status")}
            <select
              className="gw-input"
              name="status"
              defaultValue={query.status ?? ""}
            >
              <option value="">{t("admin.operations.allStatuses")}</option>
              {["new", "shortlisting", "sent", "hired", "closed"].map(
                (status) => (
                  <option key={status} value={status}>
                    {t(`admin.operations.${status}`)}
                  </option>
                ),
              )}
            </select>
          </label>
          <button className="gw-button">{t("admin.operations.filter")}</button>
        </form>
      )}
      <QueueTable
        rows={rows}
        pathname={pathname}
        query={raw}
        page={query.page}
        now={new Date().toISOString()}
        statusGroup={definition.status[definition.kinds.indexOf(kind)]!}
      />
      {query.id && (
        <QueueDrawer title={t("admin.operations.details")} back={back}>
          {kind === "applications" ? (
            <ApplicationDetail
              id={query.id}
              superAdmin={actor.scopes.includes("super")}
            />
          ) : kind === "kyc" || kind === "credentials" ? (
            <VerificationDetail id={query.id} kind={kind} />
          ) : kind === "services" ? (
            <ServiceDetail id={query.id} />
          ) : kind === "jobs" ? (
            <JobDetail id={query.id} />
          ) : kind === "reports" ? (
            <ReportDetail id={query.id} />
          ) : kind === "disputes" ? (
            <DisputeDetail id={query.id} messagePage={query.messagePage} />
          ) : kind === "concierge" ? (
            <ConciergeDetail id={query.id} />
          ) : kind === "payouts" ? (
            <PayoutDetail id={query.id} />
          ) : kind === "refunds" ? (
            <RefundDetail id={query.id} />
          ) : (
            <p>{t("admin.operations.unavailable")}</p>
          )}
        </QueueDrawer>
      )}
    </>
  );
}

async function PaymentTabs({ current }: { current: string }) {
  const t = await getTranslations("admin.operations");
  return (
    <div className="admin-tabs">
      {["payouts", "refunds", "flagged", "holds", "reconcile", "health"].map(
        (tab) => (
          <Link
            key={tab}
            href={`/admin/payments?tab=${tab}`}
            aria-current={current === tab ? "page" : undefined}
          >
            {t(tab)}
          </Link>
        ),
      )}
    </div>
  );
}
