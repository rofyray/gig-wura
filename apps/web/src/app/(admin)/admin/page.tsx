import Link from "next/link";
import {
  UserList,
  ShieldCheck,
  Flag,
  Scales,
  Wallet,
  ChatCircleText,
  ListChecks,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { getTranslations, getFormatter } from "next-intl/server";
import { adminScopes } from "@gigwura/server/admin/context";
import { adminStatistics } from "@gigwura/server/admin/stats";
import { getAdminContext, withAdmin } from "../../../server/admin/context";
import { AmountCell } from "../_components/primitives";
const queueIcons: Record<string, Icon> = {
  applications: UserList,
  verification: ShieldCheck,
  moderation: ShieldCheck,
  reports: Flag,
  disputes: Scales,
  payments: Wallet,
  payouts: Wallet,
  refunds: Wallet,
  concierge: ChatCircleText,
};

export default async function AdminPage() {
  const actor = await getAdminContext(),
    scope = adminScopes.find((s) => actor.scopes.includes(s))!,
    data = await withAdmin(scope, (id) => adminStatistics(id, scope)),
    t = await getTranslations(),
    f = await getFormatter();
  function label(metric: string) {
    const [group, key] = metric.split(".");
    if (group === "application" || group === "contract")
      return t(`status.${group}.${key}`);
    return t(`admin.statistics.${metric}`);
  }
  return (
    <div className="admin-overview">
      <h1>{t("admin.nav.overview")}</h1>
      <section className="admin-priority-section">
        <h2>{t("admin.operations.queueLinks")}</h2>
        <div className="admin-queue-links">
          {data.queues.map((row) => {
            const QueueIcon = queueIcons[row.queue] ?? ListChecks;
            return (
              <Link
                key={row.queue}
                href={`/admin/${row.queue}`}
                data-waiting={row.total > 0}
              >
                <QueueIcon size={25} weight="duotone" aria-hidden="true" />
                <strong>{t(`admin.nav.${row.queue}`)}</strong>
                <span className="admin-queue-total">
                  {t("admin.operations.queueCount", { count: row.total })}
                </span>
              </Link>
            );
          })}
        </div>
      </section>
      <section>
        <h2>{t("admin.operations.counts")}</h2>
        <p className="admin-data-note">{t("admin.operations.testMode")}</p>
        <dl className="admin-metrics">
          {data.counts.map((row) => (
            <div key={row.metric}>
              <dt>{label(row.metric)}</dt>
              <dd>
                {row.value === null ? (
                  t("admin.operations.unknown")
                ) : row.metric.startsWith("money.") ? (
                  <AmountCell amount={row.value} />
                ) : row.metric.startsWith("median.") ? (
                  t("admin.operations.hours", {
                    value: f.number(row.value, { maximumFractionDigits: 1 }),
                  })
                ) : row.metric === "disputes.rate" ? (
                  t("admin.operations.percent", {
                    value: f.number(row.value * 100, {
                      maximumFractionDigits: 1,
                    }),
                  })
                ) : (
                  f.number(row.value)
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
