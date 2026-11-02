import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  blocks,
  contracts,
  conversations,
  createDatabase,
  messageReads,
  messages,
  notifications,
  notificationOutbox,
  users,
  safetyEvents,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import {
  getOrCreatePairConversation,
  createContractConversation,
  sortedPair,
} from "./conversations";
import { sendMessage, postSystemMessage, registerMaskedHook } from "./messages";
import { isBlockedBetween } from "./blocks";
import { onMasked, messagingRestriction } from "../trust/index";
import {
  markRead,
  unreadTotal,
  listConversations,
  listMessages,
} from "./readState";
import { createContractUploads } from "./uploads";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  clients = localClients();
let a: Awaited<ReturnType<typeof clients.actor>>,
  b: typeof a,
  outsider: typeof a;
const contractIds: string[] = [],
  conversationIds: string[] = [],
  stored: string[] = [];
beforeAll(async () => {
  [a, b, outsider] = await Promise.all([
    clients.actor(),
    clients.actor(),
    clients.actor(),
  ]);
});
afterAll(async () => {
  registerMaskedHook(() => {});
  if (stored.length)
    await clients.admin.storage.from("contract-files").remove(stored);
  const ids = [a?.id, b?.id, outsider?.id].filter(Boolean);
  if (ids.length) {
    await db
      .delete(notificationOutbox)
      .where(inArray(notificationOutbox.userId, ids));
    await db.delete(notifications).where(inArray(notifications.userId, ids));
    await db.delete(blocks).where(inArray(blocks.blockerId, ids));
    await db.delete(safetyEvents).where(inArray(safetyEvents.userId, ids));
  }
  if (conversationIds.length) {
    await db
      .delete(messageReads)
      .where(inArray(messageReads.conversationId, conversationIds));
    await db
      .delete(messages)
      .where(inArray(messages.conversationId, conversationIds));
    await db
      .delete(conversations)
      .where(inArray(conversations.id, conversationIds));
  }
  if (contractIds.length)
    await db.delete(contracts).where(inArray(contracts.id, contractIds));
  for (const id of ids) await clients.admin.auth.admin.deleteUser(id);
  await close();
});
async function pair() {
  const row = await getOrCreatePairConversation(a.id, b.id, undefined, db);
  if (!conversationIds.includes(row.id)) conversationIds.push(row.id);
  return row;
}
it("concurrent pair creation converges with sorted participants and original context", async () => {
  const jobId = randomUUID();
  const rows = await Promise.all([
    getOrCreatePairConversation(a.id, b.id, { jobId }, db),
    getOrCreatePairConversation(b.id, a.id, { jobId }, db),
  ]);
  conversationIds.push(rows[0].id);
  expect(rows[0].id).toBe(rows[1].id);
  expect([rows[0].userA, rows[0].userB]).toEqual(sortedPair(a.id, b.id));
  expect(
    (await getOrCreatePairConversation(a.id, b.id, { jobId: randomUUID() }, db))
      .context,
  ).toEqual({ jobId });
});
it("persists only masked content; updates unread and throttles notification transactionally", async () => {
  const conversation = await pair(),
    observed: string[][] = [];
  registerMaskedHook((_tx, _sender, _conversation, kinds) => {
    observed.push(kinds);
  });
  const result = await sendMessage(
    a.id,
    conversation.id,
    "Call 0241234567",
    [],
    db,
  );
  expect(result.body).toBe("Call •••");
  expect(observed).toEqual([["phone"]]);
  await sendMessage(a.id, conversation.id, "Please check the brief", [], db);
  expect(await unreadTotal(b.id, db)).toBe(2);
  const [row] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversation.id));
  expect(JSON.stringify(row)).not.toContain("0241234567");
  expect(
    await db
      .select()
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, b.id),
          eq(notifications.type, "message_received"),
        ),
      ),
  ).toHaveLength(1);
});
it("rejects outsiders, blocks in both directions, suspended senders and pair attachments", async () => {
  const conversation = await pair();
  await expect(
    sendMessage(outsider.id, conversation.id, "Hello", [], db),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await db.insert(blocks).values({ blockerId: b.id, blockedId: a.id });
  expect(await isBlockedBetween(a.id, b.id, db)).toBe(true);
  expect(await isBlockedBetween(b.id, a.id, db)).toBe(true);
  await expect(
    sendMessage(a.id, conversation.id, "Hello", [], db),
  ).rejects.toMatchObject({ code: "BLOCKED" });
  await db.delete(blocks).where(eq(blocks.blockerId, b.id));
  await db.update(users).set({ status: "suspended" }).where(eq(users.id, a.id));
  await expect(
    sendMessage(a.id, conversation.id, "Hello", [], db),
  ).rejects.toMatchObject({ code: "SUSPENDED" });
  await db.update(users).set({ status: "active" }).where(eq(users.id, a.id));
  await expect(
    sendMessage(
      a.id,
      conversation.id,
      "Hello",
      [
        {
          path: "fake.pdf",
          name: "fake.pdf",
          mime: "application/pdf",
          size: 1,
        },
      ],
      db,
    ),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
it("read actions enforce ownership and preserve other users' counts", async () => {
  const conversation = await pair();
  await expect(
    markRead(outsider.id, conversation.id, db),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    listMessages(outsider.id, conversation.id, db),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await markRead(b.id, conversation.id, db);
  expect(await unreadTotal(b.id, db)).toBe(0);
  expect(
    (await listConversations(b.id, undefined, db)).items.map((row) => row.id),
  ).toContain(conversation.id);
  expect(
    (await listConversations(outsider.id, undefined, db)).items,
  ).toHaveLength(0);
});
it("rolls back message, unread and outbox if safety hook fails", async () => {
  const conversation = await pair();
  const before = await listMessages(a.id, conversation.id, db);
  registerMaskedHook(() => {
    throw new Error("hook failure");
  });
  await expect(
    sendMessage(a.id, conversation.id, "0241234567", [], db),
  ).rejects.toThrow("hook failure");
  expect(await listMessages(a.id, conversation.id, db)).toEqual(before);
  expect(await unreadTotal(b.id, db)).toBe(0);
  registerMaskedHook(() => {});
});
it("contract conversation is unique, unmasks pair and authenticates real attachments", async () => {
  const [contract] = await db
    .insert(contracts)
    .values({
      clientId: a.id,
      freelancerId: b.id,
      source: "custom_offer",
      title: "Messaging test",
      type: "milestones",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      configVersion: 1,
      clientEntityType: "individual",
    })
    .returning();
  contractIds.push(contract!.id);
  const rows = await Promise.all([
    db.transaction((tx) => createContractConversation(tx, contract!.id)),
    db.transaction((tx) => createContractConversation(tx, contract!.id)),
  ]);
  conversationIds.push(rows[0].id);
  expect(rows[0].id).toBe(rows[1].id);
  const conversation = await pair();
  expect(
    (await sendMessage(a.id, conversation.id, "0241234567", [], db)).masked,
  ).toBe(false);
  const storage = clients.admin.storage.from("contract-files");
  const uploads = createContractUploads(
    {
      async signUpload(path) {
        const { data, error } = await storage.createSignedUploadUrl(path);
        if (error || !data) throw error;
        return data;
      },
      async signDownload(path) {
        const { data, error } = await storage.createSignedUrl(path, 60);
        if (error || !data) throw error;
        return data.signedUrl;
      },
    },
    db,
  );
  await expect(
    uploads.signContractUpload(outsider.id, {
      contractId: contract!.id,
      fileName: "work.pdf",
      size: 5,
      mime: "application/pdf",
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  const signed = await uploads.signContractUpload(a.id, {
    contractId: contract!.id.toUpperCase(),
    fileName: "work.pdf",
    size: 5,
    mime: "application/pdf",
  });
  expect(signed.path.startsWith(`${contract!.id}/${a.id}/`)).toBe(true);
  const upload = await a.client.storage
    .from("contract-files")
    .uploadToSignedUrl(signed.path, signed.token, Buffer.from("%PDF-"), {
      contentType: "application/pdf",
    });
  expect(upload.error).toBeNull();
  stored.push(signed.path);
  const attachment = {
    path: signed.path,
    name: "work.pdf",
    size: 5,
    mime: "application/pdf",
  };
  await expect(
    sendMessage(a.id, rows[0].id, "Delivered", [attachment], db),
  ).resolves.toMatchObject({ attachments: [attachment] });
  await expect(
    sendMessage(b.id, rows[0].id, "Stolen upload", [attachment], db),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    uploads.signContractDownload(outsider.id, signed.path),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(
    (await uploads.signContractDownload(b.id, signed.path)).signedUrl,
  ).toContain("token=");
  const denied = await outsider.client.storage
    .from("contract-files")
    .upload(
      `${contract!.id}/${outsider.id}/outsider.pdf`,
      Buffer.from("%PDF-"),
      { contentType: "application/pdf" },
    );
  expect(denied.error).not.toBeNull();
  await db.transaction((tx) =>
    postSystemMessage(tx, rows[0].id, "offer_sent", { title: "Offer" }),
  );
  expect(
    (await listMessages(a.id, rows[0].id, db)).at(-1)?.system,
  ).toMatchObject({ type: "offer_sent" });
});
it("RLS permits participant reads and forbids other users and client inserts", async () => {
  const conversation = await pair();
  expect(
    (
      await b.client
        .from("messages")
        .select("id")
        .eq("conversation_id", conversation.id)
    ).data?.length,
  ).toBeGreaterThan(0);
  expect(
    (
      await outsider.client
        .from("messages")
        .select("id")
        .eq("conversation_id", conversation.id)
    ).data,
  ).toEqual([]);
  expect(
    (
      await a.client.from("messages").insert({
        conversation_id: conversation.id,
        sender_id: a.id,
        body: "forged",
      })
    ).error,
  ).not.toBeNull();
});
it("enforces rolling minute/day quotas across conversations", async () => {
  const conversation = await pair();
  const records = await db
    .insert(messages)
    .values(
      Array.from({ length: 30 }, () => ({
        conversationId: conversation.id,
        senderId: outsider.id,
        body: "quota fixture",
      })),
    )
    .returning({ id: messages.id });
  // A participant with 30 recent rows cannot bypass the rolling quota via token refills.
  await db
    .update(messages)
    .set({ senderId: b.id })
    .where(
      inArray(
        messages.id,
        records.map((r) => r.id),
      ),
    );
  await expect(
    sendMessage(b.id, conversation.id, "burst", [], db),
  ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  await db
    .update(messages)
    .set({ createdAt: new Date(Date.now() - 120000) })
    .where(
      inArray(
        messages.id,
        records.map((r) => r.id),
      ),
    );
  await db.insert(messages).values(
    Array.from({ length: 470 }, () => ({
      conversationId: conversation.id,
      senderId: b.id,
      body: "quota fixture",
      createdAt: new Date(Date.now() - 120000),
    })),
  );
  await expect(
    sendMessage(b.id, conversation.id, "daily", [], db),
  ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  await db.execute(
    sql`delete from public.rate_limits where key in (${`message:${a.id}`},${`message:${b.id}`},${`message:${outsider.id}`})`,
  );
});
it("pages 25 conversations without losing equal or sub-millisecond timestamps", async () => {
  const made = await db
    .insert(contracts)
    .values(
      Array.from({ length: 27 }, () => ({
        clientId: outsider.id,
        freelancerId: b.id,
        source: "custom_offer" as const,
        title: "Inbox page",
        type: "milestones" as const,
        platformFeeBps: 1000,
        processingFeeBps: 195,
        configVersion: 1,
        clientEntityType: "individual" as const,
      })),
    )
    .returning({ id: contracts.id });
  contractIds.push(...made.map((row) => row.id));
  const [userA, userB] = sortedPair(outsider.id, b.id);
  const inbox = await db
    .insert(conversations)
    .values(
      made.map((row) => ({
        kind: "contract" as const,
        contractId: row.id,
        userA,
        userB,
        hasContract: true,
        updatedAt: sql`'2020-01-01T12:00:00.123456Z'::timestamptz`,
      })),
    )
    .returning({ id: conversations.id });
  conversationIds.push(...inbox.map((row) => row.id));
  const first = await listConversations(outsider.id, undefined, db);
  expect(first.items).toHaveLength(25);
  expect(first.nextCursor?.updatedAt).toBe("2020-01-01T12:00:00.123456Z");
  const second = await listConversations(outsider.id, first.nextCursor!, db);
  expect(second.items).toHaveLength(2);
  expect(
    new Set([...first.items, ...second.items].map((row) => row.id)).size,
  ).toBe(27);
  expect(second.nextCursor).toBeNull();
});
it("orders system messages by insertion time inside an older caller transaction", async () => {
  const conversation = await pair();
  await db.transaction(async (tx) => {
    await tx.execute(sql`select now()`);
    const [later] = await db
      .insert(messages)
      .values({
        conversationId: conversation.id,
        senderId: a.id,
        body: "arrived after transaction start",
        createdAt: sql`clock_timestamp()`,
      })
      .returning({ id: messages.id });
    await postSystemMessage(tx, conversation.id, "offer_sent", {
      title: "New offer",
    });
    const [row] = await tx.execute<{ ordered: boolean }>(
      sql`select newest.created_at > previous.created_at as ordered from public.conversations c join public.messages newest on newest.id=(c.last_message->>'id')::uuid join public.messages previous on previous.id=${later!.id} where c.id=${conversation.id}`,
    );
    expect(row?.ordered).toBe(true);
  });
});

it("preserves concierge provenance when reopening a pair conversation", async () => {
  const conciergeRequestId = randomUUID();
  const row = await getOrCreatePairConversation(
    a.id,
    outsider.id,
    { conciergeRequestId },
    db,
  );
  conversationIds.push(row.id);
  expect(row.context).toEqual({ conciergeRequestId });
  const reopened = await getOrCreatePairConversation(
    outsider.id,
    a.id,
    undefined,
    db,
  );
  expect(reopened.id).toBe(row.id);
  expect(reopened.context).toEqual({ conciergeRequestId });
});

it("records masked strikes atomically and keeps blocked contract chat available", async () => {
  registerMaskedHook(onMasked);
  const pairRow = await getOrCreatePairConversation(
    outsider.id,
    a.id,
    undefined,
    db,
  );
  if (!conversationIds.includes(pairRow.id)) conversationIds.push(pairRow.id);
  for (let i = 0; i < 6; i++)
    expect(
      (
        await sendMessage(
          outsider.id,
          pairRow.id,
          "Please call 0241234567",
          [],
          db,
        )
      ).body,
    ).not.toContain("0241234567");
  expect(await messagingRestriction(outsider.id, db)).toEqual({
    flagged: true,
    contractOnly: true,
  });
  await expect(
    sendMessage(outsider.id, pairRow.id, "A normal seventh message", [], db),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  const [contract] = await db
    .insert(contracts)
    .values({
      clientId: a.id,
      freelancerId: outsider.id,
      source: "custom_offer",
      title: "Blocked contract support",
      type: "milestones",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      configVersion: 1,
      clientEntityType: "individual",
    })
    .returning();
  contractIds.push(contract!.id);
  const room = await db.transaction((tx) =>
    createContractConversation(tx, contract!.id),
  );
  conversationIds.push(room.id);
  await db.insert(blocks).values({ blockerId: a.id, blockedId: outsider.id });
  expect(
    (
      await sendMessage(
        outsider.id,
        room.id,
        "Please resolve the funded work here.",
        [],
        db,
      )
    ).body,
  ).toContain("funded work");
  await expect(
    sendMessage(
      outsider.id,
      pairRow.id,
      "A pair conversation remains blocked.",
      [],
      db,
    ),
  ).rejects.toMatchObject({ code: "BLOCKED" });
  registerMaskedHook(() => {});
});
