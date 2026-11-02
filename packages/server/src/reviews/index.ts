import "server-only";
import { and, eq, or, desc, sql } from "drizzle-orm";
import {
  contracts,
  reviews,
  freelancerProfiles,
  clientProfiles,
  services,
  getDatabase,
  type Transaction,
} from "@gigwura/db";
import { reviewInputSchema } from "@gigwura/shared/schemas/trust";
import { DomainError } from "@gigwura/shared/errors";
import { z } from "zod";
import { clock } from "../clock";
import {
  enqueueTask,
  registerTaskHandler,
  type TaskHandler,
} from "../scheduler/queue";
import { maskContactInfo } from "../messaging/contactInfo";
import { notify } from "../notify";
import { trustAdmin } from "../trust/common";
import { recomputeRanking } from "../search/index";
import { refreshServiceSnapshots } from "../services/index";
import {
  active,
  participant,
  quota,
  trustConfig,
  DAY,
  audit,
  type Connection,
} from "../trust/common";

export async function openReviewWindow(tx: Transaction, contractId: string) {
  const [c] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId))
    .for("update");
  if (
    !c ||
    !["completed", "ended"].includes(c.state) ||
    c.releasedPesewas <= 0 ||
    c.reviewWindowClosesAt
  )
    return;
  const { timers } = await trustConfig(tx),
    closes = new Date(clock.now().getTime() + timers.review_window_days * DAY);
  await tx
    .update(contracts)
    .set({ reviewWindowClosesAt: closes })
    .where(eq(contracts.id, c.id));
  await enqueueTask(tx, "publish_reviews", c.id, closes);
  for (const id of [c.clientId, c.freelancerId])
    await notify(
      tx,
      id,
      "review_prompt",
      { contractId: c.id, title: c.title, days: timers.review_window_days },
      { email: true },
    );
}
export async function refreshReviewAggregates(tx: Transaction, userId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`review-aggregate:${userId}`},0))`,
  );
  const [aggregate] = await tx
    .select({
      average: sql<number>`coalesce(round(avg(${reviews.overall}) filter(where ${reviews.direction}='client_to_freelancer'),1),0)::float8`,
      count: sql<number>`count(*) filter(where ${reviews.direction}='client_to_freelancer')::int`,
      clientAverage: sql<number>`coalesce(round(avg(${reviews.overall}) filter(where ${reviews.direction}='freelancer_to_client'),1),0)::float8`,
      clientCount: sql<number>`count(*) filter(where ${reviews.direction}='freelancer_to_client')::int`,
    })
    .from(reviews)
    .where(
      and(eq(reviews.revieweeId, userId), eq(reviews.status, "published")),
    );
  const stats = {
    rating_avg: aggregate!.average,
    rating_count: aggregate!.count,
  };
  await tx
    .update(freelancerProfiles)
    .set({
      stats: sql`${freelancerProfiles.stats} || ${JSON.stringify(stats)}::jsonb`,
    })
    .where(eq(freelancerProfiles.userId, userId));
  await tx
    .update(clientProfiles)
    .set({
      stats: sql`${clientProfiles.stats} || ${JSON.stringify({ rating_avg: aggregate!.clientAverage, reviews_count: aggregate!.clientCount })}::jsonb`,
    })
    .where(eq(clientProfiles.userId, userId));
  await recomputeRanking(userId, tx);
  await refreshServiceSnapshots(userId, tx);
  const serviceRows = await tx
    .select({ id: services.id })
    .from(services)
    .where(eq(services.freelancerId, userId));
  for (const service of serviceRows) {
    const [a] = await tx
      .select({
        average: sql<number>`coalesce(round(avg(${reviews.overall}),1),0)::float8`,
        count: sql<number>`count(*)::int`,
      })
      .from(reviews)
      .innerJoin(contracts, eq(contracts.id, reviews.contractId))
      .where(
        and(
          eq(contracts.serviceId, service.id),
          eq(reviews.direction, "client_to_freelancer"),
          eq(reviews.status, "published"),
        ),
      );
    await tx
      .update(services)
      .set({
        stats: sql`${services.stats} || ${JSON.stringify({ rating_avg: a!.average, rating_count: a!.count })}::jsonb`,
      })
      .where(eq(services.id, service.id));
  }
  await enqueueTask(
    tx,
    "refresh_snapshots",
    "00000000-0000-4000-8000-000000000001",
    clock.now(),
    clock.now().getTime(),
  );
}
async function publish(tx: Transaction, contractId: string) {
  const published = await tx
    .update(reviews)
    .set({ status: "published", publishedAt: clock.now() })
    .where(
      and(eq(reviews.contractId, contractId), eq(reviews.status, "sealed")),
    )
    .returning();
  for (const r of published.sort((a, b) =>
    a.revieweeId.localeCompare(b.revieweeId),
  )) {
    await refreshReviewAggregates(tx, r.revieweeId);
    await notify(
      tx,
      r.revieweeId,
      "review_received",
      { contractId, reviewId: r.id },
      { email: true },
    );
  }
  return published;
}
export const publishReviewsTask: TaskHandler = async (task, tx) => {
  const [c] = await tx
    .select()
    .from(contracts)
    .where(eq(contracts.id, task.refId))
    .for("update");
  if (c?.reviewWindowClosesAt && c.reviewWindowClosesAt <= clock.now())
    await publish(tx, c.id);
};
export function registerReviewTasks() {
  registerTaskHandler("publish_reviews", publishReviewsTask);
}
export async function submitReview(
  userId: string,
  input: unknown,
  db: Connection = getDatabase(),
) {
  const data = reviewInputSchema.parse(input);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const [c] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, data.contractId))
      .for("update");
    if (!c) throw new DomainError("FORBIDDEN");
    const revieweeId = participant(c, userId);
    if (
      !c.reviewWindowClosesAt ||
      c.reviewWindowClosesAt <= clock.now() ||
      c.releasedPesewas <= 0
    )
      throw new DomainError("ILLEGAL_TRANSITION");
    if ((data.direction === "client_to_freelancer") !== (c.clientId === userId))
      throw new DomainError("FORBIDDEN");
    if (
      (
        await tx
          .select({ id: reviews.id })
          .from(reviews)
          .where(
            and(eq(reviews.contractId, c.id), eq(reviews.reviewerId, userId)),
          )
      ).length
    )
      throw new DomainError("REVIEW_EXISTS");
    await quota(tx, userId, "reviews", 10);
    const scores = Object.values(data.ratings),
      overall =
        Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) /
        10;
    const [review] = await tx
      .insert(reviews)
      .values({
        contractId: c.id,
        reviewerId: userId,
        revieweeId,
        direction: data.direction,
        ratings: data.ratings,
        overall: String(overall),
        text: maskContactInfo(data.text, { hasContract: false }).text,
      })
      .returning();
    const both = await tx
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.contractId, c.id));
    if (both.length === 2) await publish(tx, c.id);
    return { id: review!.id };
  });
}
export async function replyToReview(
  userId: string,
  reviewId: string,
  text: string,
  db: Connection = getDatabase(),
) {
  const body = z.string().trim().min(10).max(600).parse(text);
  return db.transaction(async (tx) => {
    await active(tx, userId);
    const [r] = await tx
      .select()
      .from(reviews)
      .where(eq(reviews.id, z.uuid().parse(reviewId)))
      .for("update");
    if (!r || r.revieweeId !== userId || r.status !== "published")
      throw new DomainError("FORBIDDEN");
    if (r.reply) throw new DomainError("REPLY_EXISTS");
    await tx
      .update(reviews)
      .set({
        reply: {
          text: maskContactInfo(body, { hasContract: false }).text,
          at: clock.now().toISOString(),
        },
      })
      .where(eq(reviews.id, r.id));
  });
}
export async function hideReviewInTx(
  tx: Transaction,
  adminId: string,
  reviewId: string,
  reason: string,
) {
  const scopes = await trustAdmin(tx, adminId);
  z.string().trim().min(10).max(2000).parse(reason);
  const [ref] = await tx
    .select({ contractId: reviews.contractId })
    .from(reviews)
    .where(eq(reviews.id, reviewId));
  if (!ref) throw new DomainError("FORBIDDEN");
  await tx
    .select({ id: contracts.id })
    .from(contracts)
    .where(eq(contracts.id, ref.contractId))
    .for("update");
  const [r] = await tx
    .select()
    .from(reviews)
    .where(eq(reviews.id, reviewId))
    .for("update");
  if (!r) throw new DomainError("FORBIDDEN");
  if (r.status === "hidden") return;
  if (r.status !== "published") throw new DomainError("ILLEGAL_TRANSITION");
  await tx
    .update(reviews)
    .set({ status: "hidden", hiddenReason: reason })
    .where(eq(reviews.id, r.id));
  await refreshReviewAggregates(tx, r.revieweeId);
  await audit(
    tx,
    adminId,
    scopes,
    "review.hidden",
    "reviews",
    r.id,
    reason,
    { status: r.status },
    { status: "hidden" },
  );
}
export const hideReview = (
  adminId: string,
  id: string,
  reason: string,
  db: Connection = getDatabase(),
) => db.transaction((tx) => hideReviewInTx(tx, adminId, id, reason));
export async function listReviews(
  revieweeId: string,
  page = 1,
  db: Connection = getDatabase(),
) {
  z.number().int().min(1).max(1000).parse(page);
  return db
    .select({
      id: reviews.id,
      contractId: reviews.contractId,
      reviewerId: reviews.reviewerId,
      overall: reviews.overall,
      ratings: reviews.ratings,
      text: reviews.text,
      reply: reviews.reply,
      publishedAt: reviews.publishedAt,
    })
    .from(reviews)
    .where(
      and(eq(reviews.revieweeId, revieweeId), eq(reviews.status, "published")),
    )
    .orderBy(desc(reviews.publishedAt))
    .limit(10)
    .offset((page - 1) * 10);
}
export async function contractReviews(
  userId: string,
  contractId: string,
  db: Connection = getDatabase(),
) {
  const [c] = await db
    .select()
    .from(contracts)
    .where(eq(contracts.id, contractId));
  if (!c) throw new DomainError("FORBIDDEN");
  participant(c, userId);
  return db
    .select()
    .from(reviews)
    .where(
      and(
        eq(reviews.contractId, contractId),
        or(eq(reviews.reviewerId, userId), eq(reviews.status, "published")),
      ),
    );
}
