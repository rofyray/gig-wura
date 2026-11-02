import "server-only";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import {
  getDatabase,
  users,
  type Database,
  type Transaction,
} from "@gigwura/db";
import { DomainError } from "@gigwura/shared/errors";
import { hashIdentifier } from "../crypto";
import { enqueueTask } from "../scheduler/queue";
export interface ExportStorage {
  put(path: string, bytes: Uint8Array): Promise<void>;
  get(path: string): Promise<Uint8Array>;
  remove(paths: string[]): Promise<void>;
}
type RightsRequest = {
  id: string;
  user_id: string;
  kind: "export" | "deletion";
  status: "pending" | "ready" | "done" | "failed";
  storage_path: string | null;
  token_hash: string | null;
  expires_at: string | null;
  consumed_at: string | null;
  created_at: string;
};
async function lockedUser(tx: Transaction, userId: string) {
  const [user] = await tx
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new DomainError("UNAUTHENTICATED");
  return user;
}
export async function deletionBlockers(tx: Transaction, userId: string) {
  const [result] = await tx.execute<{
    contracts: boolean;
    funds: boolean;
    wallet: boolean;
  }>(
    sql`select exists(select 1 from public.contracts where (client_id=${userId}::uuid or freelancer_id=${userId}::uuid) and state not in ('completed','cancelled','ended')) as contracts, exists(select 1 from public.milestones m join public.contracts c on c.id=m.contract_id where (c.client_id=${userId}::uuid or c.freelancer_id=${userId}::uuid) and m.state in ('funding_pending','funded','submitted','revision_requested','approved','in_dispute')) as funds, exists(select 1 from public.ledger_accounts where id like ${`wallet:${userId}:%`} and balance_pesewas<>0) as wallet`,
  );
  return Object.entries(result ?? {})
    .filter(([, blocked]) => blocked)
    .map(([reason]) => reason);
}
export function createDataRights(deps: {
  db?: Database | Transaction;
  storage: ExportStorage;
  sendReady: (
    tx: Transaction,
    userId: string,
    requestId: string,
  ) => Promise<void>;
  purgeIdentity: (userId: string) => Promise<void>;
  now?: () => Date;
}) {
  const db = deps.db ?? getDatabase();
  const now = () => deps.now?.() ?? new Date();
  return {
    async requestDataExport(userId: string) {
      return db.transaction(async (tx) => {
        const user = await lockedUser(tx, userId);
        if (user.status !== "active") throw new DomainError("SUSPENDED");
        const [existing] = await tx.execute<{ id: string }>(
          sql`select id from public.data_rights_requests where user_id=${userId}::uuid and kind='export' and status='pending' order by created_at desc limit 1`,
        );
        if (existing) return existing;
        const id = randomUUID();
        await tx.execute(
          sql`insert into public.data_rights_requests(id,user_id,kind) values(${id}::uuid,${userId}::uuid,'export')`,
        );
        await enqueueTask(tx, "data_export", id, now());
        return { id };
      });
    },
    async runExport(tx: Transaction, requestId: string) {
      const [request] = await tx.execute<RightsRequest>(
        sql`select * from public.data_rights_requests where id=${requestId}::uuid and kind='export' for update`,
      );
      if (!request || request.status !== "pending") return;
      const user = await lockedUser(tx, request.user_id);
      if (user.status !== "active") {
        await tx.execute(
          sql`update public.data_rights_requests set status='failed' where id=${requestId}::uuid`,
        );
        return;
      }
      const id = request.user_id;
      const [profile, client, contracts, messages, payments, payouts] =
        await Promise.all([
          tx.execute(
            sql`select handle,headline,bio,region,city,languages,category_ids,subcategory_ids,skills,tools,hourly_guide_pesewas,project_from_pesewas,monthly_from_pesewas,availability,experience,education,certifications,application_status,badges from public.freelancer_profiles where user_id=${id}::uuid`,
          ),
          tx.execute(
            sql`select name,business_name,entity_type,industry,team_size,region,city,links from public.client_profiles where user_id=${id}::uuid`,
          ),
          tx.execute(
            sql`select id,title,state,type,created_at,updated_at from public.contracts where client_id=${id}::uuid or freelancer_id=${id}::uuid`,
          ),
          tx.execute(
            sql`select m.id,m.conversation_id,m.sender_id,m.created_at from public.messages m join public.conversations c on c.id=m.conversation_id where c.user_a=${id}::uuid or c.user_b=${id}::uuid`,
          ),
          tx.execute(
            sql`select id,contract_id,milestone_id,status,amount_pesewas,created_at from public.payments where client_id=${id}::uuid`,
          ),
          tx.execute(
            sql`select id,status,amount_pesewas,created_at from public.payouts where user_id=${id}::uuid`,
          ),
        ]);
      const bytes = new TextEncoder().encode(
        JSON.stringify({
          version: 1,
          exportedAt: now().toISOString(),
          user: {
            id,
            displayName: user.displayName,
            email: user.email,
            phone: user.phoneE164,
            notificationPrefs: user.notificationPrefs,
          },
          freelancerProfile: profile[0] ?? null,
          clientProfile: client[0] ?? null,
          contracts,
          messages,
          payments,
          payouts,
        }),
      );
      if (bytes.byteLength > 10 * 1024 * 1024)
        throw new Error("Export exceeds private bucket limit");
      const path = `${id}/${requestId}.json`;
      await deps.storage.put(path, bytes);
      const expires = new Date(now().getTime() + 7 * 86400000);
      const token = hashIdentifier(
        `export:${id}:${requestId}:${expires.toISOString()}`,
      );
      await tx.execute(
        sql`update public.data_rights_requests set status='ready',storage_path=${path},expires_at=${expires.toISOString()}::timestamptz,token_hash=${hashIdentifier(token)},completed_at=${now().toISOString()}::timestamptz where id=${requestId}::uuid`,
      );
      // Delivery points to the authenticated export page; bearer material is never queued or logged.
      await deps.sendReady(tx, id, requestId);
    },
    async exportToken(userId: string, requestId: string) {
      const [request] = await db.execute<RightsRequest>(
        sql`select * from public.data_rights_requests where id=${requestId}::uuid and user_id=${userId}::uuid and kind='export' and status='ready' and consumed_at is null and expires_at>${now().toISOString()}::timestamptz`,
      );
      if (!request?.expires_at) throw new DomainError("FORBIDDEN");
      return hashIdentifier(
        `export:${userId}:${requestId}:${new Date(request.expires_at).toISOString()}`,
      );
    },
    async downloadExport(userId: string, requestId: string, token: string) {
      return db.transaction(async (tx) => {
        const user = await lockedUser(tx, userId);
        if (user.status !== "active") throw new DomainError("FORBIDDEN");
        const [request] = await tx.execute<RightsRequest>(
          sql`select * from public.data_rights_requests where id=${requestId}::uuid and user_id=${userId}::uuid and kind='export' for update`,
        );
        if (
          !request ||
          request.status !== "ready" ||
          request.consumed_at ||
          !request.expires_at ||
          new Date(request.expires_at) <= now() ||
          !request.storage_path?.startsWith(`${userId}/`) ||
          !request.token_hash
        )
          throw new DomainError("FORBIDDEN");
        const digest = hashIdentifier(token);
        if (
          digest.length !== request.token_hash.length ||
          !timingSafeEqual(Buffer.from(digest), Buffer.from(request.token_hash))
        )
          throw new DomainError("FORBIDDEN");
        const bytes = await deps.storage.get(request.storage_path);
        await tx.execute(
          sql`update public.data_rights_requests set consumed_at=${now().toISOString()}::timestamptz,status='done' where id=${requestId}::uuid`,
        );
        return bytes;
      });
    },
    async requestAccountDeletion(userId: string) {
      return db.transaction(async (tx) => {
        const user = await lockedUser(tx, userId);
        if (user.status !== "active") throw new DomainError("SUSPENDED");
        const reasons = await deletionBlockers(tx, userId);
        if (reasons.length) return { ok: false as const, reasons };
        const id = randomUUID(),
          pseudonym = `Deleted member ${userId.slice(0, 8)}`;
        await tx
          .update(users)
          .set({
            status: "deleted",
            displayName: pseudonym,
            avatarPath: null,
            notificationPrefs: {},
          })
          .where(eq(users.id, userId));
        await tx.execute(
          sql`update public.freelancer_profiles set published=false,headline=null,bio=null where user_id=${userId}::uuid`,
        );
        await tx.execute(
          sql`update public.client_profiles set name=${pseudonym},business_name=null where user_id=${userId}::uuid`,
        );
        // Remove public identity projections now, preserving financial history.
        await tx.execute(
          sql`update public.services set status='archived',freelancer_snapshot=jsonb_build_object('display_name',${pseudonym}::text) where freelancer_id=${userId}::uuid`,
        );
        await tx.execute(
          sql`update public.jobs set status=case when status in ('draft','pending_review','open') then 'cancelled'::public.job_status else status end,client_snapshot=jsonb_build_object('display_name',${pseudonym}::text) where client_id=${userId}::uuid`,
        );
        await tx.execute(
          sql`update public.proposals set status=case when status in ('submitted','shortlisted') then 'withdrawn'::public.proposal_status else status end,freelancer_snapshot=jsonb_build_object('display_name',${pseudonym}::text) where freelancer_id=${userId}::uuid`,
        );
        await tx.execute(
          sql`insert into public.data_rights_requests(id,user_id,kind) values(${id}::uuid,${userId}::uuid,'deletion')`,
        );
        await enqueueTask(
          tx,
          "account_purge",
          id,
          new Date(now().getTime() + 30 * 86400000),
        );
        return { ok: true as const, id };
      });
    },
    async purgeAccount(tx: Transaction, requestId: string) {
      const [request] = await tx.execute<RightsRequest>(
        sql`select * from public.data_rights_requests where id=${requestId}::uuid and kind='deletion' for update`,
      );
      if (!request || request.status !== "pending") return;
      if (
        new Date(request.created_at).getTime() + 30 * 86400000 >
        now().getTime()
      )
        throw new Error("Account retention window has not elapsed");
      const user = await lockedUser(tx, request.user_id);
      if (
        user.status !== "deleted" ||
        (await deletionBlockers(tx, user.id)).length
      )
        throw new Error("Account purge blocked");
      await deps.purgeIdentity(user.id);
      await tx
        .update(users)
        .set({
          email: null,
          phoneE164: null,
          phoneVerifiedAt: null,
          onboarding: {},
          suspension: null,
          lastSeenAt: null,
        })
        .where(eq(users.id, user.id));
      await tx.execute(
        sql`delete from public.portfolio_items where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`delete from public.freelancer_profiles where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`delete from public.client_profiles where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`delete from public.kyc_verifications where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`delete from public.credentials where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`delete from public.step_up_tokens where user_id=${user.id}::uuid`,
      );
      // Clear only the deleted sender's cached excerpt; keep counterpart previews.
      await tx.execute(
        sql`update public.conversations set last_message=null where last_message->>'sender_id'=${user.id}::text and (user_a=${user.id}::uuid or user_b=${user.id}::uuid)`,
      );
      await tx.execute(
        sql`update public.messages set body='',attachments='[]' where sender_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`update public.services set status='archived',description=null,freelancer_snapshot=jsonb_build_object('display_name',${user.displayName}::text) where freelancer_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`update public.jobs set client_snapshot=jsonb_build_object('display_name',${user.displayName}::text) where client_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`update public.proposals set freelancer_snapshot=jsonb_build_object('display_name',${user.displayName}::text) where freelancer_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`update public.payout_methods set account_name=${user.displayName},account_number_masked='[deleted]' where user_id=${user.id}::uuid`,
      );
      await tx.execute(
        sql`update public.receipts r set counterparty_name=${user.displayName} from public.contracts c where r.contract_id=c.id and ((c.client_id=${user.id}::uuid and r.user_id=c.freelancer_id) or (c.freelancer_id=${user.id}::uuid and r.user_id=c.client_id))`,
      );
      await tx.execute(
        sql`update public.data_rights_requests set status='done',completed_at=${now().toISOString()}::timestamptz where id=${requestId}::uuid`,
      );
    },
    async pruneExports(tx: Transaction) {
      const rows = await tx.execute<RightsRequest>(
        sql`select * from public.data_rights_requests where kind='export' and ((storage_path is not null and expires_at<=${now().toISOString()}::timestamptz) or (status='pending' and created_at<${new Date(now().getTime() - 7 * 86400000).toISOString()}::timestamptz)) for update skip locked`,
      );
      for (const row of rows) {
        await deps.storage.remove([
          row.storage_path ?? `${row.user_id}/${row.id}.json`,
        ]);
        await tx.execute(
          sql`update public.data_rights_requests set storage_path=null,token_hash=null,status='done' where id=${row.id}::uuid`,
        );
      }
      return rows.length;
    },
  };
}
