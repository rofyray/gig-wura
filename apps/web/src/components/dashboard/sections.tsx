import Link from "next/link";
import { getTranslations, getFormatter } from "next-intl/server";
import { formatGHS, pesewas } from "@gigwura/shared/money";
import { categories } from "@gigwura/shared/categories";
import type {
  clientDashboard,
  freelancerDashboard,
  dashboardNeedsYou,
  earningsSummary,
} from "@gigwura/server/dashboard/index";
import { MoneyCard, Stamp } from "@/ui/signature";

type ClientData = Awaited<ReturnType<typeof clientDashboard>>;
type FreelancerData = Awaited<ReturnType<typeof freelancerDashboard>>;
type EarningsData = Awaited<ReturnType<typeof earningsSummary>>;
export async function DashboardLoading({ needs = false }: { needs?: boolean }) {
  const t = await getTranslations();
  return (
    <section
      className="dashboard-panel"
      aria-busy="true"
      aria-label={t("common.label.loading")}
    >
      {needs && <h2>{t("dashboard.needs.title")}</h2>}
      <div className="dashboard-skeleton" aria-hidden />
      <div
        className="dashboard-skeleton dashboard-skeleton-short"
        aria-hidden
      />
    </section>
  );
}
export async function NeedsYou({
  data,
}: {
  data: Promise<Awaited<ReturnType<typeof dashboardNeedsYou>>>;
}) {
  const [items, t] = await Promise.all([data, getTranslations()]);
  return (
    <section
      className="dashboard-panel dashboard-needs"
      aria-labelledby="needs-you-title"
    >
      <h2 id="needs-you-title">{t("dashboard.needs.title")}</h2>
      {items.length === 0 ? (
        <p className="dashboard-empty">{t("dashboard.needs.empty")}</p>
      ) : (
        <ul className="dashboard-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href} className="dashboard-next">
                <span>
                  <strong>{t(`dashboard.needs.${item.kind}`)}</strong>
                  {item.title && (
                    <span className="dashboard-secondary">{item.title}</span>
                  )}
                </span>
                <span aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
async function Contracts({ rows }: { rows: ClientData["contracts"] }) {
  const t = await getTranslations(),
    f = await getFormatter();
  return (
    <section className="dashboard-panel">
      <div className="dashboard-section-heading">
        <h2>{t("dashboard.contracts.title")}</h2>
        <Link href="/workroom">{t("dashboard.contracts.all")}</Link>
      </div>
      {!rows.length && (
        <p className="dashboard-empty">{t("dashboard.contracts.empty")}</p>
      )}
      <ul className="dashboard-list">
        {rows.map((row) => (
          <li key={row.id}>
            <div className="dashboard-row">
              <h3>
                <Link href={`/workroom/${row.id}`}>{row.title}</Link>
              </h3>
              <span>{t(`status.contract.${row.state}`)}</span>
            </div>
            {row.type === "monthly" && (
              <p className="dashboard-secondary">
                {t("dashboard.contracts.monthly")}
              </p>
            )}
            {row.milestoneTitle && (
              <p>
                {t("dashboard.contracts.next")}: {row.milestoneTitle}
              </p>
            )}
            {row.dueAt && (
              <p className="dashboard-secondary">
                {t("dashboard.contracts.due", {
                  date: f.dateTime(row.dueAt, {
                    dateStyle: "medium",
                    timeZone: "Africa/Accra",
                  }),
                })}
              </p>
            )}
            <div className="dashboard-row dashboard-held">
              <span>{t("wallet.inSecurePay.label")}</span>
              <strong className="gw-money">{formatGHS(row.inSecurePay)}</strong>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
export async function ClientSections({ data }: { data: Promise<ClientData> }) {
  const [value, t, f] = await Promise.all([
    data,
    getTranslations(),
    getFormatter(),
  ]);
  return (
    <>
      <Contracts rows={value.contracts} />
      <section className="dashboard-panel">
        <div className="dashboard-section-heading">
          <h2>{t("dashboard.jobs.title")}</h2>
          <Link href="/jobs">{t("dashboard.jobs.all")}</Link>
        </div>
        {!value.jobs.length && (
          <p className="dashboard-empty">{t("dashboard.jobs.empty")}</p>
        )}
        <ul className="dashboard-list">
          {value.jobs.map((job) => (
            <li key={job.id}>
              <div className="dashboard-row">
                <h3>
                  <Link
                    href={
                      job.status === "draft"
                        ? `/jobs/${job.id}/edit`
                        : `/jobs/${job.id}`
                    }
                  >
                    {job.title}
                  </Link>
                </h3>
                <span>{t(`status.job.${job.status}`)}</span>
              </div>
              <p>
                {t("dashboard.jobs.proposals", { count: job.proposalCount })}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="dashboard-panel">
        <div className="dashboard-section-heading">
          <h2>{t("dashboard.payments.title")}</h2>
          <Link href="/wallet">{t("dashboard.payments.all")}</Link>
        </div>
        {!value.payments.length && (
          <p className="dashboard-empty">{t("payments.empty")}</p>
        )}
        <ul className="dashboard-list">
          {value.payments.map((payment) => (
            <li key={payment.id}>
              <div className="dashboard-row">
                <h3>{payment.title}</h3>
                <strong className="gw-money">
                  {formatGHS(payment.amount)}
                </strong>
              </div>
              <p className="dashboard-secondary">
                <time dateTime={payment.createdAt.toISOString()}>
                  {f.dateTime(payment.createdAt, {
                    dateStyle: "medium",
                    timeZone: "Africa/Accra",
                  })}
                </time>{" "}
                · {t(`status.payment.${payment.status}`)}
              </p>
              {payment.receiptId && (
                <Link href={`/receipts/${payment.receiptId}`}>
                  {t("dashboard.payments.receipt")}
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
export async function ClientShortcuts() {
  const t = await getTranslations();
  return (
    <section className="dashboard-panel">
      <h2>{t("dashboard.shortcuts.title")}</h2>
      <div className="dashboard-shortcuts">
        <Link className="gw-button" data-tone="primary" href="/jobs/new">
          {t("dashboard.shortcuts.post")}
        </Link>
        <Link className="gw-button" href="/search?type=services">
          {t("dashboard.shortcuts.browse")}
        </Link>
        <Link href="/concierge">{t("dashboard.shortcuts.concierge")}</Link>
      </div>
    </section>
  );
}
export async function FreelancerSections({
  data,
}: {
  data: Promise<FreelancerData>;
}) {
  const [value, t] = await Promise.all([data, getTranslations()]);
  return (
    <>
      {value.profile.applicationStatus !== "approved" && (
        <section className="dashboard-panel">
          <h2>{t("dashboard.profile.title")}</h2>
          <dl className="dashboard-facts">
            <dt>{t("dashboard.profile.application")}</dt>
            <dd>
              {t(`status.application.${value.profile.applicationStatus}`)}
            </dd>
            <dt>{t("dashboard.profile.identity")}</dt>
            <dd>{t(`status.kyc.${value.profile.kycStatus}`)}</dd>
          </dl>
          <div className="dashboard-shortcuts">
            <Link
              href={
                value.profile.applicationStatus === "draft"
                  ? "/onboarding/freelancer"
                  : "/onboarding/status"
              }
            >
              {t("dashboard.profile.manage")}
            </Link>
            {value.profile.kycStatus !== "verified" && (
              <Link href="/onboarding/verify">
                {t("dashboard.profile.verify")}
              </Link>
            )}
          </div>
        </section>
      )}
      <Contracts rows={value.contracts} />
      <section className="dashboard-panel">
        <h2>{t("dashboard.proposals.title")}</h2>
        <p>{t("dashboard.proposals.used", value.allowance)}</p>
        <div className="dashboard-shortcuts">
          <Link href="/proposals">{t("dashboard.proposals.view")}</Link>
          <Link href="/jobs/find">{t("dashboard.proposals.find")}</Link>
        </div>
      </section>
      <section className="dashboard-balances" aria-label={t("wallet.title")}>
        <MoneyCard
          label={t("wallet.available.label")}
          amount={pesewas(value.wallet.available)}
          stamp={
            <Stamp
              label={t("wallet.available.label")}
              ariaLabel={t("wallet.available.label")}
              tone="onDark"
            />
          }
        />
        <dl className="dashboard-facts">
          <dt>{t("wallet.inSecurePay.label")}</dt>
          <dd className="gw-money">{formatGHS(value.wallet.inSecurePay)}</dd>
          <dt>{t("wallet.clearing.label")}</dt>
          <dd className="gw-money">{formatGHS(value.wallet.clearing)}</dd>
        </dl>
        <Link href="/wallet">{t("dashboard.earnings.wallet")}</Link>
      </section>
    </>
  );
}
export async function EarningsSection({
  data,
}: {
  data: Promise<EarningsData>;
}) {
  const [value, t] = await Promise.all([data, getTranslations()]);
  const category = (id: string | null) =>
    id && Object.hasOwn(categories, id)
      ? t(categories[id as keyof typeof categories].nameKey)
      : t("dashboard.earnings.uncategorised");
  return (
    <section
      className="dashboard-panel dashboard-earnings"
      aria-labelledby="earnings-title"
    >
      <h2 id="earnings-title">{t("dashboard.earnings.title")}</h2>
      <p className="dashboard-secondary">{t("dashboard.earnings.hint")}</p>
      <dl className="dashboard-earnings-totals">
        {(["thisMonth", "lastMonth", "lifetime"] as const).map((key) => (
          <div key={key}>
            <dt>{t(`dashboard.earnings.${key}`)}</dt>
            <dd className="gw-money">{formatGHS(value.totals[key])}</dd>
          </div>
        ))}
      </dl>
      <form method="get" action="/dashboard" className="dashboard-period">
        <label className="gw-field">
          {t("dashboard.earnings.from")}
          <input
            className="gw-input"
            name="from"
            type="date"
            required
            defaultValue={value.period.from}
          />
        </label>
        <label className="gw-field">
          {t("dashboard.earnings.to")}
          <input
            className="gw-input"
            name="to"
            type="date"
            required
            defaultValue={value.period.to}
          />
        </label>
        <button className="gw-button">{t("dashboard.earnings.apply")}</button>
      </form>
      <h3>{t("dashboard.earnings.period")}</h3>
      <dl className="dashboard-facts">
        {(["gross", "fee", "net"] as const).map((key) => (
          <div key={key}>
            <dt>{t(`dashboard.earnings.${key}`)}</dt>
            <dd className="gw-money">{formatGHS(value.totals[key])}</dd>
          </div>
        ))}
      </dl>
      <a
        className="dashboard-download"
        href={`/dashboard/earnings.csv?${new URLSearchParams(value.period)}`}
      >
        {t("dashboard.earnings.download")}
      </a>
      {value.byClient.length === 0 ? (
        <p className="dashboard-empty">{t("dashboard.earnings.empty")}</p>
      ) : (
        <div className="dashboard-breakdowns">
          <section>
            <h3>{t("dashboard.earnings.byClient")}</h3>
            <dl className="dashboard-breakdown-list">
              {value.byClient.map((row) => (
                <div key={row.id}>
                  <dt>{row.name}</dt>
                  <dd className="gw-money">{formatGHS(row.net)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section>
            <h3>{t("dashboard.earnings.byCategory")}</h3>
            <dl className="dashboard-breakdown-list">
              {value.byCategory.map((row) => (
                <div key={row.id ?? "other"}>
                  <dt>{category(row.id)}</dt>
                  <dd className="gw-money">{formatGHS(row.net)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </section>
  );
}
