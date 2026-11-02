import { afterAll, beforeAll, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@gigwura/db/supabase.types";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  conversations,
  messages,
  milestones,
  notifications,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { getOrCreatePairConversation } from "./conversations";
import { RealtimeStore } from "../../../../apps/web/src/lib/realtime/store";
import { supabaseTransport } from "../../../../apps/web/src/lib/realtime/supabase";
import { RealtimeLoadError } from "../../../../apps/web/src/lib/realtime/loadError";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  clients = localClients();
type Actor = { id: string; client: SupabaseClient<Database> };
const actors: Actor[] = [],
  stops: (() => void)[] = [];
let conversationId: string, contractId: string, milestoneId: string;
beforeAll(async () => {
  const created = await Promise.all([
    clients.actor(),
    clients.actor(),
    clients.actor(),
  ]);
  for (const actor of created) {
    const client = createClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    actors.push({ id: actor.id, client });
    const { data } = await actor.client.auth.getSession();
    if (!data.session) throw new Error("Authenticated test JWT required");
    const { error } = await client.auth.setSession(data.session);
    if (error) throw error;
    await client.realtime.setAuth(data.session.access_token);
  }
  conversationId = (
    await getOrCreatePairConversation(
      actors[0]!.id,
      actors[1]!.id,
      undefined,
      db,
    )
  ).id;
  const [contract] = await db
    .insert(contracts)
    .values({
      clientId: actors[0]!.id,
      freelancerId: actors[1]!.id,
      title: "Realtime fixture",
      type: "milestones",
      source: "custom_offer",
      platformFeeBps: 1000,
      processingFeeBps: 195,
      configVersion: 1,
      clientEntityType: "individual",
    })
    .returning();
  contractId = contract!.id;
  const [milestone] = await db
    .insert(milestones)
    .values({
      contractId,
      seq: 1,
      kind: "milestone",
      title: "Realtime fixture",
      amountPesewas: 10000,
    })
    .returning();
  milestoneId = milestone!.id;
  await db.insert(messages).values(
    Array.from({ length: 55 }, (_, i) => ({
      conversationId,
      senderId: actors[0]!.id,
      body: `Fixture ${i}`,
      createdAt: new Date(Date.now() - (55 - i) * 1000),
    })),
  );
});
afterAll(async () => {
  stops.forEach((stop) => stop());
  for (const actor of actors) await actor.client.removeAllChannels();
  if (conversationId) {
    await db
      .delete(messages)
      .where(eq(messages.conversationId, conversationId));
    await db.delete(conversations).where(eq(conversations.id, conversationId));
  }
  if (contractId) {
    await db.delete(milestones).where(eq(milestones.contractId, contractId));
    await db.delete(contracts).where(eq(contracts.id, contractId));
  }
  for (const actor of actors) {
    await db.delete(notifications).where(eq(notifications.userId, actor.id));
    await clients.admin.auth.admin.deleteUser(actor.id);
  }
  await close();
});
it("delivers INSERT and UPDATE to two participants under 2s while an outsider JWT receives neither", async () => {
  const failures: string[] = [];
  const views = actors.map((actor) =>
    new RealtimeStore({
      ...supabaseTransport(actor.client),
      async load(...args) {
        try {
          return await supabaseTransport(actor.client).load(...args);
        } catch (error) {
          failures.push(
            error instanceof RealtimeLoadError
              ? `${error.status}:${error.code}`
              : "unclassified",
          );
          throw error;
        }
      },
    }).view<"messages">({
      table: "messages",
      id: conversationId,
    }),
  );
  for (const view of views) stops.push(view.subscribe(() => {}));
  await expect
    .poll(
      () => ({
        statuses: views.map((view) => view.getSnapshot().status),
        failures,
      }),
      {
        timeout: 12000,
      },
    )
    .toEqual({ statuses: ["ready", "ready", "ready"], failures: [] });
  expect(views[0]!.getSnapshot().data).toHaveLength(50);
  expect(views[0]!.getSnapshot().data[0]!.body).toBe("Fixture 5");
  expect(views[2]!.getSnapshot().data).toEqual([]);
  const received: number[] = [];
  const start = performance.now();
  for (let i = 0; i < 2; i++)
    stops.push(
      views[i]!.subscribe(() => {
        if (
          views[i]!.getSnapshot().data.some(
            (row) => row.body === "Live message",
          ) &&
          !received[i]
        )
          received[i] = performance.now() - start;
      }),
    );
  const [message] = await db
    .insert(messages)
    .values({ conversationId, senderId: actors[0]!.id, body: "Live message" })
    .returning();
  await expect
    .poll(() => received.filter(Boolean).length, {
      timeout: 2000,
      interval: 20,
    })
    .toBe(2);
  expect(Math.max(...received)).toBeLessThan(2000);
  await db
    .update(messages)
    .set({ body: "Updated message" })
    .where(eq(messages.id, message!.id));
  await expect
    .poll(
      () =>
        views
          .slice(0, 2)
          .every((view) =>
            view
              .getSnapshot()
              .data.some((row) => row.body === "Updated message"),
          ),
      { timeout: 2000, interval: 20 },
    )
    .toBe(true);
  // Keep the outsider's real JWT subscription alive beyond the receipt bound.
  await new Promise((resolve) => setTimeout(resolve, 2100));
  expect(views[2]!.getSnapshot().data).toEqual([]);
  expect(actors[0]!.client.getChannels()).toHaveLength(1);
  expect(actors[1]!.client.getChannels()).toHaveLength(1);
  await actors[0]!.client.realtime.disconnect();
  await expect.poll(() => views[0]!.getSnapshot().status).toBe("reconnecting");
  await db.insert(messages).values({
    conversationId,
    senderId: actors[1]!.id,
    body: "Sent while offline",
  });
  actors[0]!.client.realtime.connect();
  await expect
    .poll(() => views[0]!.getSnapshot().status, { timeout: 12000 })
    .toBe("ready");
  expect(
    views[0]!
      .getSnapshot()
      .data.some((row) => row.body === "Sent while offline"),
  ).toBe(true);
});
it("streams notification read updates and milestone funding with row-level access controls", async () => {
  const owner = new RealtimeStore(supabaseTransport(actors[0]!.client));
  const outsider = new RealtimeStore(supabaseTransport(actors[2]!.client));
  const notice = owner.view<"notifications">({ table: "notifications" });
  const foreignNotice = outsider.view<"notifications">({
    table: "notifications",
  });
  const milestone = owner.view<"milestones">({
    table: "milestones",
    id: milestoneId,
  });
  const foreignMilestone = outsider.view<"milestones">({
    table: "milestones",
    id: milestoneId,
  });
  for (const view of [notice, foreignNotice, milestone, foreignMilestone])
    stops.push(view.subscribe(() => {}));
  await expect
    .poll(
      () =>
        [notice, foreignNotice, milestone, foreignMilestone].every(
          (view) => view.getSnapshot().status === "ready",
        ),
      { timeout: 12000 },
    )
    .toBe(true);
  expect(foreignMilestone.getSnapshot().data).toEqual([]);
  const [notification] = await db
    .insert(notifications)
    .values({
      userId: actors[0]!.id,
      type: "milestone_funded",
      titleKey: "notif.milestone_funded.title",
      bodyKey: "notif.milestone_funded.body",
    })
    .returning();
  await db
    .update(milestones)
    .set({ state: "funded", fundedAt: new Date() })
    .where(eq(milestones.id, milestoneId));
  await expect
    .poll(() => notice.getSnapshot().data[0]?.id, {
      timeout: 2000,
      interval: 20,
    })
    .toBe(notification!.id);
  await expect
    .poll(() => milestone.getSnapshot().data[0]?.state, {
      timeout: 2000,
      interval: 20,
    })
    .toBe("funded");
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(eq(notifications.id, notification!.id));
  await expect
    .poll(() => notice.getSnapshot().data[0]?.read_at != null, {
      timeout: 2000,
      interval: 20,
    })
    .toBe(true);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  expect(foreignNotice.getSnapshot().data).toEqual([]);
  expect(foreignMilestone.getSnapshot().data).toEqual([]);
});
