import Link from "next/link";
import { WorkroomTrustPanel } from "@/components/trust/WorkroomTrustPanel";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { getSessionUser } from "@/server/auth/session";
import {
  getContractHeader,
  getContractView,
  getContractTab,
  getContractFiles,
} from "@gigwura/server/contracts/index";
import { serviceConfig } from "@gigwura/server/services/index";
import { getDatabase } from "@gigwura/db";
import { listMessages } from "@gigwura/server/messaging/readState";
import { formatGHS } from "@gigwura/shared/money";
import { WorkroomShell } from "@/components/workroom/shell";
import { SupportLink } from "@/components/support/SupportLink";
import { Stamp } from "@/ui/signature";
import { Funding, MilestoneWatcher } from "@/components/workroom/funding";
import {
  DeliveryForm,
  ReviewDelivery,
  Lifecycle,
} from "@/components/workroom/actions";
import { Download } from "@/components/workroom/files";
import { Chat } from "@/components/messages/chat";
import { orderRequirementsSchema } from "@gigwura/server/services/order";
import {
  SubmittedRequirements,
  DeliveryAttachments,
  MilestoneChecklist,
} from "@/components/workroom/read-only";
import { Requirements } from "@/components/workroom/requirements";
import { FeeBreakdown } from "@/components/securepay/FeeBreakdown";
const tabs = [
  "messages",
  "milestones",
  "deliveries",
  "files",
  "activity",
] as const;
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ contractId: string }>;
  searchParams: Promise<{ tab?: string; step?: string; cursor?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const { contractId } = await params,
    query = await searchParams,
    t = await getTranslations();
  const header = await getContractHeader(user.id, contractId).catch(() => null);
  if (!header) notFound();
  const c = header.contract;
  const requirements =
    c.source === "service"
      ? orderRequirementsSchema.safeParse(c.requirements)
      : null;
  const requirementsOpen =
    (query.step === "requirements" ||
      query.tab === "requirements" ||
      !query.tab) &&
    header.role === "client" &&
    c.state === "awaiting_requirements" &&
    requirements?.success &&
    !!requirements.data.due_at;
  const needsDelivery =
    (header.role === "client" &&
      header.currentMilestone?.state === "submitted") ||
    (header.role === "freelancer" &&
      ["funded", "revision_requested"].includes(
        header.currentMilestone?.state ?? "",
      ));
  const tab = z
      .enum(tabs)
      .catch(needsDelivery ? "deliveries" : "milestones")
      .parse(query.tab),
    config = await serviceConfig(getDatabase()),
    view =
      tab === "milestones" || tab === "deliveries"
        ? await getContractView(user.id, c.id)
        : null;
  const records =
    tab === "activity"
      ? await getContractTab(user.id, c.id, tab, query.cursor)
      : null;
  const files =
    tab === "files"
      ? await getContractFiles(user.id, c.id, query.cursor)
      : null;
  const history =
    tab === "deliveries"
      ? await getContractTab(user.id, c.id, "deliveries", query.cursor)
      : null;
  const date = (value: string | Date) =>
    new Intl.DateTimeFormat("en-GH", {
      dateStyle: "medium",
      timeZone: "Africa/Accra",
    }).format(new Date(value));
  return (
    <WorkroomShell>
      <header className="workroom-heading">
        <div>
          <p className="workroom-meta">{t(`status.contract.${c.state}`)}</p>
          <h1>{c.title}</h1>
          <p>
            {t("workroom.header.with", {
              name: header.counterpart.displayName,
            })}
          </p>
          <SupportLink context={{ contractId: c.id }} />
        </div>
        <div className="workroom-money">
          <span>{t("contracts.summary.inSecurePay")}</span>
          <strong>
            {formatGHS(
              Math.max(
                0,
                c.fundedPesewas - c.releasedPesewas - c.refundedPesewas,
              ),
            )}
          </strong>
        </div>
      </header>
      <nav className="workroom-tabs" aria-label={t("nav.workroom")}>
        {tabs.map((item) => (
          <Link
            key={item}
            aria-current={tab === item ? "page" : undefined}
            href={`/workroom/${c.id}?tab=${item}`}
          >
            {t(`workroom.tabs.${item}`)}
          </Link>
        ))}
      </nav>
      {c.state === "awaiting_requirements" && header.role === "client" && (
        <Link
          className="workroom-button"
          href={`/workroom/${c.id}?step=requirements`}
        >
          {t("services.requirements.title")}
        </Link>
      )}
      {requirementsOpen && requirements?.success && (
        <Requirements
          contractId={c.id}
          userId={user.id}
          questions={requirements.data.questions}
          dueAt={requirements.data.due_at!}
        />
      )}
      {requirements?.success && requirements.data.submitted_at && (
        <SubmittedRequirements
          title={t("services.requirements.title")}
          questions={requirements.data.questions}
          answers={requirements.data.answers}
        />
      )}
      {tab === "messages" && header.conversationId && (
        <Chat
          conversationId={header.conversationId}
          contractId={c.id}
          userId={user.id}
          initial={await listMessages(user.id, header.conversationId)}
        />
      )}
      {view?.milestones.map((m) => (
        <article className="workroom-panel" key={m.id}>
          {!["released", "refunded", "cancelled"].includes(m.state) && (
            <MilestoneWatcher milestoneId={m.id} state={m.state} />
          )}
          <div className="workroom-row">
            <h2>{m.title}</h2>
            <Stamp
              label={t(`status.milestone.${m.state}`)}
              ariaLabel={t(`status.milestone.${m.state}`)}
              tone={
                m.state === "funded" || m.state === "released"
                  ? "green"
                  : m.state === "submitted"
                    ? "ochre"
                    : "charcoal"
              }
            />
          </div>
          <p>{formatGHS(m.amountPesewas)}</p>
          {m.dueDate && (
            <p>{t("workroom.milestone.due", { date: date(m.dueDate) })}</p>
          )}
          {m.cycleStart && m.cycleEnd && (
            <p>
              {t("retainer.cycle", {
                number: m.seq,
                start: date(m.cycleStart),
                end: date(m.cycleEnd),
              })}
            </p>
          )}
          {header.role === "client" && c.type === "monthly" && (
            <MilestoneChecklist
              title={t("retainer.checklist")}
              items={m.checklist}
            />
          )}
          {tab === "milestones" && (
            <>
              <FeeBreakdown
                amountPesewas={m.amountPesewas}
                processingFeeBps={c.processingFeeBps}
                platformFeeBps={c.platformFeeBps}
                title={m.title}
                firstName={header.counterpart.displayName}
                autoApproveDays={config.timers.auto_approve_days}
                variant={header.role === "client" ? "compact" : "freelancer"}
              />
              {header.role === "client" &&
                (m.availableActions.includes("fund") ||
                  m.state === "funding_pending") && (
                  <Funding
                    milestoneId={m.id}
                    contractId={c.id}
                    amountPesewas={m.amountPesewas}
                    processingFeeBps={c.processingFeeBps}
                    platformFeeBps={c.platformFeeBps}
                    title={m.title}
                    firstName={header.counterpart.displayName}
                    autoApproveDays={config.timers.auto_approve_days}
                    state={m.state}
                  />
                )}
              <div className="workroom-actions">
                {m.receiptId && header.role === "client" && (
                  <Link href={`/receipts/${m.receiptId}`}>
                    {t("receipt.download")}
                  </Link>
                )}
              </div>
            </>
          )}
          {tab === "deliveries" && (
            <>
              {m.latestDelivery && (
                <>
                  <p>{m.latestDelivery.message}</p>
                  <DeliveryAttachments
                    files={m.latestDelivery.files}
                    links={m.latestDelivery.links}
                  />
                </>
              )}
              {m.autoApproveAt && m.workState === "submitted" && (
                <p>
                  {t("delivery.countdown", { date: date(m.autoApproveAt) })}
                </p>
              )}
              {m.availableActions.includes("deliver") && (
                <DeliveryForm
                  milestoneId={m.id}
                  contractId={c.id}
                  checklist={z
                    .array(z.object({ text: z.string(), done: z.boolean() }))
                    .catch([])
                    .parse(m.checklist)}
                />
              )}{" "}
              {m.availableActions.includes("approve") && (
                <ReviewDelivery
                  milestoneId={m.id}
                  amount={m.approvalToFreelancerPesewas}
                  name={header.counterpart.displayName}
                  revisionsLeft={Math.max(
                    0,
                    c.revisionsPerDelivery - m.revisionsUsed,
                  )}
                />
              )}
            </>
          )}
        </article>
      ))}
      {tab === "deliveries" && history?.kind === "deliveries" && (
        <details className="workroom-panel">
          <summary>{t("delivery.history")}</summary>
          {history.items.map((d) => (
            <article key={d.id}>
              <p>{date(d.createdAt)}</p>
              <p>{d.message}</p>
              <DeliveryAttachments files={d.files} links={d.links} />
              {d.clientFeedback && <blockquote>{d.clientFeedback}</blockquote>}
            </article>
          ))}
          {history.nextCursor && (
            <Link
              href={`/workroom/${c.id}?tab=deliveries&cursor=${history.nextCursor}`}
            >
              {t("common.action.showMore")}
            </Link>
          )}
        </details>
      )}
      {records?.kind === "activity" && (
        <>
          {!records.items.length && <p>{t("workroom.activity.empty")}</p>}
          {records.items.map((a) => {
            const params = z
              .record(z.string(), z.union([z.string(), z.number()]))
              .catch({})
              .parse(a.payload);
            return (
              <article className="workroom-panel" key={a.id}>
                <p>
                  {t(`activity.${a.type}`, {
                    actor: header.counterpart.displayName,
                    name: header.counterpart.displayName,
                    title: c.title,
                    amount: "",
                    ...params,
                  })}
                </p>
                <small>{date(a.createdAt)}</small>
              </article>
            );
          })}
        </>
      )}
      {files && (
        <>
          {files.files.length === 0 && <p>{t("workroom.files.empty")}</p>}
          {files.files.map((file, index) => (
            <div className="workroom-panel" key={`${file.path}:${index}`}>
              <Download file={file} />
            </div>
          ))}
          {files.nextCursor && (
            <Link
              href={`/workroom/${c.id}?tab=files&cursor=${files.nextCursor}`}
            >
              {t("common.action.showMore")}
            </Link>
          )}
        </>
      )}
      {records?.nextCursor && (
        <Link
          href={`/workroom/${c.id}?tab=${tab}&cursor=${records.nextCursor}`}
        >
          {t("common.action.showMore")}
        </Link>
      )}
      <WorkroomTrustPanel contractId={c.id} userId={user.id} />
      <Lifecycle
        contractId={c.id}
        monthly={c.type === "monthly"}
        state={c.state}
      />
    </WorkroomShell>
  );
}
