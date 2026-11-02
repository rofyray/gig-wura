import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  createDatabase,
  users,
  ledgerAccounts,
  type Transaction,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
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
