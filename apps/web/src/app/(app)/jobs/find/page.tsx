import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { listAvailableJobs } from "@gigwura/server/jobs/index";
import { jobQuerySchema } from "@gigwura/server/jobs/queries";
import { getSessionUser } from "@/server/auth/session";
import { categories } from "@gigwura/shared/categories";
import { ghana_region, language_code } from "@gigwura/shared/enums";
import { formatGHS, toPesewas } from "@gigwura/shared/money";
import { JobShell } from "@/components/jobs/shell";
export default async function FindJobs({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams,
    t = await getTranslations(),
    user = await getSessionUser();
  const moneyFilters: Record<string, number> = {};
  for (const [param, field] of [
    ["minPrice", "minBudget"],
    ["maxPrice", "maxBudget"],
  ] as const) {
    const value = query[param];
    if (typeof value === "string" && /^\d+(\.\d{1,2})?$/.test(value))
      try {
        moneyFilters[field] = toPesewas(value);
      } catch {
        /* Ignore out-of-range filter values. */
      }
  }
  const parsed = jobQuerySchema.safeParse(
    Object.fromEntries(
      Object.entries(query).filter(
        ([, v]) => typeof v === "string" && v !== "",
      ),
    ),
  );
  const input = parsed.success
    ? { ...parsed.data, ...moneyFilters }
    : jobQuerySchema.parse({});
  const rows = await listAvailableJobs(
    user?.status === "active" ? user.id : null,
    input,
  );
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(input))
    if (v !== undefined) next.set(k, String(v));
  next.set("page", String(input.page + 1));
  return (
    <JobShell>
      <header className="job-heading">
        <h1>{t("jobs.feed.title")}</h1>
      </header>
      <div className="job-grid">
        <section>
          {rows.length === 0 && (
            <p className="job-note">{t("jobs.feed.empty")}</p>
          )}
          {rows.map((job) => (
            <article key={job.id} className="job-card">
              <div className="job-meta">
                <span>
                  {t(`jobs.post.contractType.${job.contractType}.label`)}
                </span>
                {job.invited && <strong>{t("jobs.detail.invited")}</strong>}
                {job.activeClient && <span>{t("jobs.feed.activeClient")}</span>}
              </div>
              <h2>
                <Link href={`/j/${job.id}`}>{job.title}</Link>
              </h2>
              <p className="job-money">
                {formatGHS(job.budgetMinPesewas ?? 0)}
              </p>
              <p>{job.description?.slice(0, 240)}</p>
              <p>{t("jobs.detail.proposals", { count: job.proposalCount })}</p>
            </article>
          ))}
          {rows.length === 25 && (
            <Link className="job-link" href={`/jobs/find?${next}`}>
              {t("common.action.showMore")}
            </Link>
          )}
        </section>
        <aside className="job-panel job-filters">
          <details>
            <summary>{t("discover.filters.title")}</summary>
            <form className="job-form" action="/jobs/find">
              <label className="job-label">
                {t("jobs.feed.category")}
                <select
                  className="job-control"
                  name="category"
                  defaultValue={input.category ?? ""}
                >
                  <option value="">{t("jobs.feed.all")}</option>
                  {Object.entries(categories).map(([id, c]) => (
                    <option key={id} value={id}>
                      {t(c.nameKey)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="job-label">
                {t("jobs.post.contractType.label")}
                <select
                  className="job-control"
                  name="contractType"
                  defaultValue={input.contractType ?? ""}
                >
                  <option value="">{t("jobs.feed.all")}</option>
                  {["milestones", "monthly"].map((v) => (
                    <option key={v} value={v}>
                      {t(`jobs.post.contractType.${v}.label`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="job-label">
                {t("jobs.feed.region")}
                <select
                  className="job-control"
                  name="region"
                  defaultValue={input.region ?? ""}
                >
                  <option value="">{t("jobs.feed.all")}</option>
                  {ghana_region.map((v) => (
                    <option key={v} value={v}>
                      {t(`common.region.${v}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="job-label">
                {t("jobs.feed.language")}
                <select
                  className="job-control"
                  name="language"
                  defaultValue={input.language ?? ""}
                >
                  <option value="">{t("jobs.feed.all")}</option>
                  {language_code.map((v) => (
                    <option key={v} value={v}>
                      {t(`common.language.${v}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="job-label">
                {t("jobs.feed.sort")}
                <select
                  className="job-control"
                  name="sort"
                  defaultValue={input.sort}
                >
                  <option value="newest">{t("jobs.feed.newest")}</option>
                  <option value="budget">{t("jobs.feed.budget")}</option>
                </select>
              </label>
              <fieldset className="job-offer-fields">
                <legend>{t("jobs.post.step.budget")}</legend>
                <label className="job-label">
                  {t("jobs.post.budget.min")}
                  <input
                    className="job-control"
                    name="minPrice"
                    inputMode="decimal"
                    defaultValue={
                      typeof query.minPrice === "string" ? query.minPrice : ""
                    }
                    placeholder={formatGHS(0)}
                  />
                </label>
                <label className="job-label">
                  {t("jobs.post.budget.max")}
                  <input
                    className="job-control"
                    name="maxPrice"
                    inputMode="decimal"
                    defaultValue={
                      typeof query.maxPrice === "string" ? query.maxPrice : ""
                    }
                    placeholder={formatGHS(0)}
                  />
                </label>
              </fieldset>
              <button className="job-link" type="submit">
                {t("jobs.feed.apply")}
              </button>
            </form>
          </details>
        </aside>
      </div>
    </JobShell>
  );
}
