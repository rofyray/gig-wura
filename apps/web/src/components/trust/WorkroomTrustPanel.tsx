import { and, eq, or } from "drizzle-orm";
import {
  contracts,
  milestones,
  users,
  ledgerAccounts,
  getDatabase,
  blocks,
} from "@gigwura/db";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { contractReviews } from "@gigwura/server/reviews/index";
import { listContractRequests } from "@gigwura/server/requests/index";
import { trustConfig, participant } from "@gigwura/server/trust/common";
import { ReviewForm } from "../reviews/ReviewForm";
import { ReviewList } from "../reviews/ReviewList";
import { RequestControls } from "./RequestControls";
import { ReportBlockControls } from "./ReportBlockControls";
import "./trust.css";
import { trustActions } from "@/server/trust/bindings";
export async function WorkroomTrustPanel({
  contractId,
  userId,
}: {
  contractId: string;
  userId: string;
}) {
  const db = getDatabase(),
    t = await getTranslations();
  const [c] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId));
  if (!c) throw new DomainError("FORBIDDEN");
  const other = participant(c, userId),
    [person] = await db
      .select({ name: users.displayName })
      .from(users)
      .where(eq(users.id, other));
  const [config, reviewRows, requests, rows, blocked] = await Promise.all([
    trustConfig(db),
    contractReviews(userId, contractId, db),
    listContractRequests(userId, contractId, db),
    db
      .select({
        id: milestones.id,
        title: milestones.title,
        state: milestones.state,
        held: ledgerAccounts.balancePesewas,
      })
      .from(milestones)
      .leftJoin(ledgerAccounts, eq(ledgerAccounts.id, sqlHold(milestones.id)))
      .where(eq(milestones.contractId, contractId)),
    db
      .select({ id: blocks.blockerId })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerId, userId), eq(blocks.blockedId, other)),
          and(eq(blocks.blockerId, other), eq(blocks.blockedId, userId)),
        ),
      ),
  ]);
  return (
    <div className="gw-trust-stack">
      {blocked.length > 0 && (
        <p className="gw-trust-note">{t("trust.block.notice")}</p>
      )}
      {c.reviewWindowClosesAt &&
        c.reviewWindowClosesAt > new Date() &&
        !reviewRows.some((r) => r.reviewerId === userId) && (
          <ReviewForm
            actions={trustActions}
            contractId={contractId}
            direction={
              c.clientId === userId
                ? "client_to_freelancer"
                : "freelancer_to_client"
            }
            days={config.timers.review_window_days}
          />
        )}
      {reviewRows.length > 0 && (
        <ReviewList
          actions={trustActions}
          reviews={reviewRows.map((r) => ({
            id: r.id,
            text: r.text,
            overall: r.overall,
            status: r.status,
            reply: z
              .object({ text: z.string() })
              .nullable()
              .catch(null)
              .parse(r.reply),
            canReply: r.revieweeId === userId && r.status === "published",
          }))}
        />
      )}
      {["active", "paused", "awaiting_requirements", "in_dispute"].includes(
        c.state,
      ) && (
        <RequestControls
          actions={trustActions}
          contractId={c.id}
          userId={userId}
          isClient={userId === c.clientId}
          name={person?.name ?? ""}
          days={config.timers.response_window_days}
          milestones={rows
            .filter(
              (m) =>
                [
                  "funded",
                  "submitted",
                  "revision_requested",
                  "partially_refunded",
                ].includes(m.state) && (m.held ?? 0) > 0,
            )
            .map((m) => ({ id: m.id, title: m.title, held: m.held ?? 0 }))}
          requests={requests.requests.map((r) => ({
            ...r,
            respondBy: r.respondBy.toISOString(),
          }))}
        />
      )}
      {requests.disputes.map((d) => (
        <a key={d.id} href={`/disputes/${d.id}`}>
          {t("trust.dispute.view")} · {t(`trust.dispute.${d.state}`)}
        </a>
      ))}
      <ReportBlockControls
        actions={trustActions}
        targetType="user"
        targetId={other}
        userId={other}
        name={person?.name ?? ""}
      />
    </div>
  );
}
import { sql, type AnyColumn } from "drizzle-orm";
function sqlHold(column: AnyColumn) {
  return sql`'hold:' || ${column}::text`;
}
