import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  ledgerAccounts,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { mediaPurgeTargets } from "./purgeMedia";
import { createDataRights } from "./dataRights";
const url = process.env.DATABASE_URL;
if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
  throw new Error("Local privacy tests only");
const connection = createDatabase(url),
  clients = localClients();
let uid: string, other: string;
const ids: string[] = [];
const rollback = new Error("rollback");
async function rolledBack(fn: (tx: Transaction) => Promise<void>) {
  try {
    await connection.db.transaction(async (tx) => {
      await tx.execute(sql`set local role service_role`);
      await fn(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}
beforeAll(async () => {
  for (let i = 0; i < 2; i++) {
    const actor = await clients.actor();
    ids.push(actor.id);
    await actor.client.auth.signOut();
  }
  uid = ids[0]!;
  other = ids[1]!;
});
afterAll(async () => {
  for (const id of ids) await clients.admin.auth.admin.deleteUser(id);
  await connection.close();
});
function fixture(tx: Transaction) {
  const objects = new Map<string, Uint8Array>();
  let date = new Date();
  const ready = vi.fn(() => Promise.resolve()),
    purge = vi.fn(() => Promise.resolve());
  const storage = {
    put: vi.fn((path: string, bytes: Uint8Array) => {
      objects.set(path, bytes);
      return Promise.resolve();
    }),
    get: vi.fn((path: string) => {
      const bytes = objects.get(path);
      if (!bytes) throw new Error("Missing export");
      return Promise.resolve(bytes);
    }),
    remove: vi.fn((paths: string[]) => {
      for (const p of paths) objects.delete(p);
      return Promise.resolve();
    }),
  };
  return {
    service: createDataRights({
      db: tx,
      storage,
      sendReady: ready,
      purgeIdentity: purge,
      now: () => date,
    }),
    objects,
    storage,
    ready,
    purge,
    advance: (days: number) => {
      date = new Date(date.getTime() + days * 86400000);
    },
  };
}
it("exports safe own projections, requires owner+token and allows only one completed download", () =>
  rolledBack(async (tx) => {
    const f = fixture(tx);
    const request = await f.service.requestDataExport(uid);
    expect(await f.service.requestDataExport(uid)).toEqual(request);
    await f.service.runExport(tx, request.id);
    expect(f.ready).toHaveBeenCalledOnce();
    const token = await f.service.exportToken(uid, request.id);
    await expect(
      f.service.exportToken(other, request.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      f.service.downloadExport(other, request.id, token),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      f.service.downloadExport(uid, request.id, "wrong"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const bytes = await f.service.downloadExport(uid, request.id, token);
    const body = new TextDecoder().decode(bytes);
    expect(JSON.parse(body)).toMatchObject({
      user: { id: uid },
      contracts: [],
      messages: [],
      payments: [],
      payouts: [],
    });
    for (const secret of [
      "token_hash",
      "id_number_hash",
      "recipient_code",
      "account_number",
      "raw_app_meta_data",
    ])
      expect(body).not.toContain(secret);
    await expect(
      f.service.downloadExport(uid, request.id, token),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }));
it("does not consume on storage failure and removes expired exports", () =>
  rolledBack(async (tx) => {
    const f = fixture(tx);
    const { id } = await f.service.requestDataExport(uid);
    await f.service.runExport(tx, id);
    const token = await f.service.exportToken(uid, id);
    f.storage.get.mockRejectedValueOnce(new Error("Storage temporary failure"));
    await expect(f.service.downloadExport(uid, id, token)).rejects.toThrow(
      "Storage temporary failure",
    );
    expect(
      (await f.service.downloadExport(uid, id, token)).length,
    ).toBeGreaterThan(0);
    f.advance(8);
    expect(await f.service.pruneExports(tx)).toBe(1);
    expect(f.objects.size).toBe(0);
  }));
it("refuses deletion with money and enforces the thirty-day retention window", () =>
  rolledBack(async (tx) => {
    const f = fixture(tx);
    await tx.insert(ledgerAccounts).values({
      id: `wallet:${uid}:available`,
      kind: "liability",
      balancePesewas: 1,
    });
    expect(await f.service.requestAccountDeletion(uid)).toEqual({
      ok: false,
      reasons: ["wallet"],
    });
    await tx
      .delete(ledgerAccounts)
      .where(eq(ledgerAccounts.id, `wallet:${uid}:available`));
    const deletion = await f.service.requestAccountDeletion(uid);
    expect(deletion.ok).toBe(true);
    if (!deletion.ok) throw new Error("Expected deletion");
    expect(
      (await tx.select().from(users).where(eq(users.id, uid)))[0]?.status,
    ).toBe("deleted");
    await expect(f.service.purgeAccount(tx, deletion.id)).rejects.toThrow(
      "retention",
    );
    f.advance(31);
    await f.service.purgeAccount(tx, deletion.id);
    expect(f.purge).toHaveBeenCalledWith(uid);
    expect(
      (await tx.select().from(users).where(eq(users.id, uid)))[0],
    ).toMatchObject({ email: null, phoneE164: null });
  }));

it("plans media cleanup by actual owner paths and retains contract evidence", () =>
  rolledBack(async (tx) => {
    const serviceId = crypto.randomUUID(),
      freeJob = crypto.randomUUID(),
      retainedJob = crypto.randomUUID(),
      foreignJob = crypto.randomUUID(),
      contractId = crypto.randomUUID();
    await tx.execute(
      sql`insert into public.services(id,freelancer_id,title,category_id,subcategory_id,gallery,tiers) values(${serviceId}::uuid,${uid}::uuid,'Owned public service media','accounting-finance','bookkeeping','[{"path":"fixture/media.webp"}]'::jsonb,'[{"key":"basic","name":"Basic","summary":"A scoped package","price_pesewas":5000,"delivery_days":7,"revisions":1,"features":["A report"]}]'::jsonb)`,
    );
    for (const [id, owner] of [
      [freeJob, uid],
      [retainedJob, uid],
      [foreignJob, other],
    ])
      await tx.execute(
        sql`insert into public.jobs(id,client_id,title,category_id,subcategory_id) values(${id}::uuid,${owner}::uuid,'Owned draft attachment job','accounting-finance','bookkeeping')`,
      );
    await tx.execute(
      sql`insert into public.contracts(id,client_id,freelancer_id,source,job_id,title,type,platform_fee_bps,processing_fee_bps,config_version,client_entity_type) values(${contractId}::uuid,${uid}::uuid,${other}::uuid,'custom_offer',${retainedJob}::uuid,'Retained contract','milestones',1000,195,1,'individual')`,
    );
    const targets = await mediaPurgeTargets(uid, tx);
    expect(targets).toContainEqual({
      bucket: "service-media",
      prefix: serviceId,
    });
    expect(targets).toContainEqual({
      bucket: "job-attachments",
      prefix: freeJob,
    });
    expect(targets).not.toContainEqual({
      bucket: "job-attachments",
      prefix: retainedJob,
    });
    expect(targets).not.toContainEqual({
      bucket: "job-attachments",
      prefix: foreignJob,
    });
    expect(
      targets.some((t) =>
        ["contract-files", "dispute-evidence"].includes(t.bucket),
      ),
    ).toBe(false);
    await tx.execute(
      sql`update public.contracts set state='completed' where id=${contractId}::uuid`,
    );
    const f = fixture(tx);
    const deletion = await f.service.requestAccountDeletion(uid);
    if (!deletion.ok) throw new Error("Expected eligible deletion");
    f.advance(31);
    await f.service.purgeAccount(tx, deletion.id);
    const [archived] = await tx.execute<{ status: string }>(
      sql`select status from public.services where id=${serviceId}::uuid`,
    );
    expect(archived?.status).toBe("archived");
  }));

it.each(["deleted", "counterparty"] as const)(
  "purges deleted chat excerpts while preserving a %s latest preview correctly",
  (sender) =>
    rolledBack(async (tx) => {
      const conversation = crypto.randomUUID(),
        [a, b] = [uid, other].sort();
      const latest = sender === "deleted" ? uid : other;
      const preview =
        sender === "deleted"
          ? "Private deleted detail"
          : "Counterparty keeps this text";
      await tx.execute(
        sql`insert into public.conversations(id,kind,user_a,user_b,last_message) values(${conversation}::uuid,'pair',${a}::uuid,${b}::uuid,jsonb_build_object('preview',${preview}::text,'sender_id',${latest}::text,'at',now()))`,
      );
      await tx.execute(
        sql`insert into public.messages(conversation_id,sender_id,body) values(${conversation}::uuid,${uid}::uuid,'Private deleted detail'),(${conversation}::uuid,${other}::uuid,'Counterparty keeps this text')`,
      );
      const f = fixture(tx),
        deletion = await f.service.requestAccountDeletion(uid);
      if (!deletion.ok) throw new Error("Deletion blocked");
      f.advance(31);
      await f.service.purgeAccount(tx, deletion.id);
      await tx.execute(
        sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: other, role: "authenticated" })},true)`,
      );
      await tx.execute(sql`set local role authenticated`);
      const [row] = await tx.execute<{
        last_message: { preview: string } | null;
      }>(
        sql`select last_message from public.conversations where id=${conversation}::uuid`,
      );
      expect(row?.last_message).toEqual(
        sender === "deleted"
          ? null
          : expect.objectContaining({
              preview: "Counterparty keeps this text",
            }),
      );
      const messages = await tx.execute<{ sender_id: string; body: string }>(
        sql`select sender_id,body from public.messages where conversation_id=${conversation}::uuid`,
      );
      expect(messages.find((m) => m.sender_id === uid)?.body).toBe("");
      expect(messages.find((m) => m.sender_id === other)?.body).toBe(
        "Counterparty keeps this text",
      );
      await tx.execute(sql`set local role service_role`);
    }),
);

it("anonymizes marketplace projections immediately and removes public listings before delayed purge", () =>
  rolledBack(async (tx) => {
    const serviceId = crypto.randomUUID(),
      jobId = crypto.randomUUID(),
      otherJob = crypto.randomUUID(),
      proposalId = crypto.randomUUID(),
      receiptId = crypto.randomUUID();
    const snapshot = JSON.stringify({
      display_name: "Private original name",
      avatar_path: "private/avatar.webp",
      handle: "private-person",
    });
    await tx.execute(
      sql`insert into public.services(id,freelancer_id,status,title,category_id,subcategory_id,gallery,tiers,freelancer_snapshot) values(${serviceId}::uuid,${uid}::uuid,'published','Public bookkeeping service','accounting-finance','bookkeeping','[{"path":"fixture/media.webp"}]','[{"key":"basic","name":"Basic","summary":"A scoped package","price_pesewas":5000,"delivery_days":7,"revisions":1,"features":["A report"]}]',${snapshot}::jsonb)`,
    );
    await tx.execute(
      sql`insert into public.jobs(id,client_id,status,title,category_id,subcategory_id,client_snapshot) values(${jobId}::uuid,${uid}::uuid,'open','Public bookkeeping job','accounting-finance','bookkeeping',${snapshot}::jsonb),(${otherJob}::uuid,${other}::uuid,'open','Counterparty job','accounting-finance','bookkeeping','{}')`,
    );
    await tx.execute(
      sql`insert into public.proposals(id,job_id,client_id,freelancer_id,cover_letter,pricing,fee_preview,freelancer_snapshot) values(${proposalId}::uuid,${otherJob}::uuid,${other}::uuid,${uid}::uuid,'A proposal covering bookkeeping requirements for this business.','{}','{}',${snapshot}::jsonb)`,
    );
    await tx.execute(
      sql`insert into public.receipts(id,number,kind,user_id,counterparty_name,lines,total_pesewas) values(${receiptId}::uuid,${`TEST-${receiptId}`},'payment',${uid}::uuid,'Retained counterparty','[]',1234)`,
    );
    const f = fixture(tx);
    expect((await f.service.requestAccountDeletion(uid)).ok).toBe(true);
    const [service] = await tx.execute<{
      status: string;
      freelancer_snapshot: unknown;
    }>(
      sql`select status,freelancer_snapshot from public.services where id=${serviceId}::uuid`,
    );
    const [job] = await tx.execute<{
      status: string;
      client_snapshot: unknown;
    }>(
      sql`select status,client_snapshot from public.jobs where id=${jobId}::uuid`,
    );
    const [proposal] = await tx.execute<{
      status: string;
      freelancer_snapshot: unknown;
    }>(
      sql`select status,freelancer_snapshot from public.proposals where id=${proposalId}::uuid`,
    );
    const anonymous = { display_name: `Deleted member ${uid.slice(0, 8)}` };
    expect(service).toEqual({
      status: "archived",
      freelancer_snapshot: anonymous,
    });
    expect(job).toEqual({ status: "cancelled", client_snapshot: anonymous });
    expect(proposal).toEqual({
      status: "withdrawn",
      freelancer_snapshot: anonymous,
    });
    expect(
      await tx.execute(
        sql`select 1 from public.receipts where id=${receiptId}::uuid and total_pesewas=1234`,
      ),
    ).toHaveLength(1);
    await tx.execute(sql`set local role anon`);
    expect(
      await tx.execute(
        sql`select id from public.services where id=${serviceId}::uuid`,
      ),
    ).toHaveLength(0);
    expect(
      await tx.execute(sql`select id from public.jobs where id=${jobId}::uuid`),
    ).toHaveLength(0);
    await tx.execute(sql`set local role service_role`);
  }));
