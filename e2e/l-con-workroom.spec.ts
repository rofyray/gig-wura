import { test, expect } from "./fixtures/auth";
import { createActorFactory } from "./fixtures/auth";
import postgres from "postgres";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const require = createRequire(import.meta.url),
  axeSource = readFileSync(
    require.resolve("axe-core", { paths: [resolve("apps/web")] }),
    "utf8",
  );
async function cleanupRows(
  clientId: string,
  freelancerId: string,
  offerId: string,
  contractId: string | undefined,
) {
  const url = process.env.DATABASE_URL!;
  if (
    new URL(url).port !== "56322" ||
    !["localhost", "127.0.0.1"].includes(new URL(url).hostname)
  )
    throw new Error("Local cleanup only");
  const connection = postgres(url, { prepare: false });
  try {
    await connection.begin(async (tx) => {
      await tx.unsafe("set local session_replication_role=replica");
      const ids = [clientId, freelancerId];
      await tx.unsafe(
        "delete from safety_events where user_id in ($1,$2)",
        ids,
      );
      await tx.unsafe(
        "delete from notification_outbox where user_id in ($1,$2)",
        ids,
      );
      await tx.unsafe(
        "delete from notifications where user_id in ($1,$2)",
        ids,
      );
      const cs = await tx.unsafe<{ id: string }[]>(
        "select id from conversations where user_a in ($1,$2) or user_b in ($1,$2)",
        ids,
      );
      for (const c of cs) {
        await tx.unsafe("delete from message_reads where conversation_id=$1", [
          c.id,
        ]);
        await tx.unsafe("delete from messages where conversation_id=$1", [
          c.id,
        ]);
        await tx.unsafe("delete from conversations where id=$1", [c.id]);
      }
      await tx.unsafe("delete from scheduled_tasks where ref_id=$1", [offerId]);
      if (contractId) {
        await tx.unsafe("delete from deliveries where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from contract_activity where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from milestones where contract_id=$1", [
          contractId,
        ]);
        await tx.unsafe("delete from contracts where id=$1", [contractId]);
      }
      await tx.unsafe("delete from offers where id=$1", [offerId]);
    });
  } finally {
    await connection.end();
  }
}
test("L-CON accept offer creates workroom; chat is live across two participants at 360px", async ({
  page,
  asUser,
  db,
  browser,
  baseURL,
}) => {
  test.setTimeout(120000);
  const client = await asUser("adjoa"),
    second = await browser.newContext({
      viewport: { width: 360, height: 800 },
    }),
    factory = createActorFactory(second, baseURL!),
    freelancer = await factory.asUser("efua"),
    freelancerPage = await second.newPage(),
    offerId = randomUUID();
  const pair = [client.id, freelancer.id].sort();
  const conversationId = randomUUID();
  const terms = {
    type: "milestones",
    title: "Bookkeeping for the new shop",
    description: "Set up records and reconcile the accounts for the new shop.",
    revisionsPerDelivery: 1,
    milestones: [
      { title: "Set up records", amountPesewas: 100000 },
      { title: "Reconcile accounts", amountPesewas: 100000 },
    ],
  };
  let contractId: string | undefined;
  try {
    const inserted = await db.from("offers").insert({
      id: offerId,
      client_id: client.id,
      freelancer_id: freelancer.id,
      created_by: "freelancer",
      source: "custom_offer",
      terms,
      expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    expect(inserted.error).toBeNull();
    expect(
      (
        await db.from("conversations").insert({
          id: conversationId,
          kind: "pair",
          user_a: pair[0]!,
          user_b: pair[1]!,
        })
      ).error,
    ).toBeNull();
    await page.goto(`/messages/${conversationId}`);
    await expect(
      page.getByRole("heading", { name: terms.title }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Accept offer", exact: true })
      .click();
    await expect(page).toHaveURL(/\/workroom\/[0-9a-f-]+$/, { timeout: 30000 });
    contractId = page.url().split("/").at(-1)!;
    const contract = await db
      .from("contracts")
      .select("state,platform_fee_bps,processing_fee_bps")
      .eq("id", contractId)
      .single();
    expect(contract.data).toEqual({
      state: "active",
      platform_fee_bps: 1000,
      processing_fee_bps: 195,
    });
    await expect(
      page.getByRole("heading", { name: terms.title, exact: true }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Messages", exact: true })
      .last()
      .click();
    await freelancerPage.goto(`/workroom/${contractId}?tab=messages`);
    await page
      .getByLabel("Write a message", { exact: true })
      .fill("The records are ready for you to review.");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(
      freelancerPage.getByText("The records are ready for you to review.", {
        exact: true,
      }),
    ).toBeVisible({ timeout: 10000 });
    await expect(
      page.getByText("The records are ready for you to review.", {
        exact: true,
      }),
    ).toHaveCount(1);
    for (const target of [page, freelancerPage])
      expect(
        await target.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: {
            run: (
              node: Document,
              opts: unknown,
            ) => Promise<{ violations: { id: string }[] }>;
          };
        }
      ).axe;
      return (
        await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations;
    });
    expect(violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: ".local/l-con-workroom-mobile.png",
      fullPage: true,
    });
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "Notifications", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    const third = await asUser("kojo");
    await page.goto(`/workroom/${contractId}`);
    await expect(page.getByText("404", { exact: true })).toBeVisible();
    expect(third.id).not.toBe(client.id);
  } finally {
    contractId ??=
      (
        await db
          .from("offers")
          .select("contract_id")
          .eq("id", offerId)
          .maybeSingle()
      ).data?.contract_id ?? undefined;
    await cleanupRows(client.id, freelancer.id, offerId, contractId);
    await factory.cleanup();
    await second.close();
  }
});

test(
  "L-CON pair chat masks contact details and loads older messages on Fast 3G",
  { tag: "@slow-network" },
  async ({ page, asUser, db, browser, baseURL }) => {
    test.setTimeout(120000);
    const client = await asUser("adjoa"),
      context = await browser.newContext(),
      factory = createActorFactory(context, baseURL!),
      freelancer = await factory.asUser("efua"),
      id = randomUUID(),
      pair = [client.id, freelancer.id].sort();
    try {
      expect(
        (
          await db
            .from("conversations")
            .insert({ id, kind: "pair", user_a: pair[0]!, user_b: pair[1]! })
        ).error,
      ).toBeNull();
      const initial = Array.from({ length: 60 }, (_, i) => ({
        conversation_id: id,
        sender_id: client.id,
        body: `History item ${i}`,
        created_at: new Date(Date.now() - 60000 + i * 100).toISOString(),
      }));
      expect((await db.from("messages").insert(initial)).error).toBeNull();
      await page.goto(`/messages/${id}`);
      await page.getByLabel("Write a message", { exact: true }).waitFor();
      await expect(
        page.getByText("Files can be shared after a contract starts."),
      ).toBeVisible();
      await page
        .getByText("History item 10", { exact: true })
        .scrollIntoViewIfNeeded();
      await expect(
        page.getByText("History item 0", { exact: true }),
      ).toBeAttached({ timeout: 20000 });
      await page
        .getByLabel("Write a message", { exact: true })
        .fill("Please call me on 0244123456");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(
        page.getByText(
          "Contact details were hidden from your message. Sharing them before a contract starts isn't allowed.",
        ),
      ).toBeVisible({ timeout: 20000 });
      const stored = await db
        .from("messages")
        .select("body,masked")
        .eq("conversation_id", id)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      expect(stored.data?.masked).toBe(true);
      expect(stored.data?.body).not.toContain("0244123456");
    } finally {
      await cleanupRows(client.id, freelancer.id, randomUUID(), undefined);
      await factory.cleanup();
      await context.close();
    }
  },
);

test("L-CON mounted chat retains more than fifty inbound messages", async ({
  page,
  asUser,
  db,
}) => {
  test.setTimeout(120000);
  const freelancer = await asUser("efua"),
    client = await asUser("adjoa"),
    id = randomUUID(),
    pair = [client.id, freelancer.id].sort();
  try {
    expect(
      (
        await db
          .from("conversations")
          .insert({ id, kind: "pair", user_a: pair[0]!, user_b: pair[1]! })
      ).error,
    ).toBeNull();
    await page.goto(`/messages/${id}`);
    await page.getByLabel("Write a message", { exact: true }).waitFor();
    for (let batch = 0; batch < 6; batch++) {
      const messages = Array.from({ length: 10 }, (_, offset) => ({
        conversation_id: id,
        sender_id: freelancer.id,
        body: `Inbound retention ${batch * 10 + offset}`,
        created_at: new Date(Date.now() + offset).toISOString(),
      }));
      expect((await db.from("messages").insert(messages)).error).toBeNull();
      await expect(
        page.getByText(`Inbound retention ${batch * 10 + 9}`, { exact: true }),
      ).toBeAttached({ timeout: 20000 });
    }
    await expect(page.locator(".workroom-bubble")).toHaveCount(60);
    await expect(
      page.getByText("Inbound retention 0", { exact: true }),
    ).toBeAttached();
    await expect(
      page.getByText("Inbound retention 59", { exact: true }),
    ).toBeAttached();
  } finally {
    await cleanupRows(client.id, freelancer.id, randomUUID(), undefined);
  }
});

test("L-CON participants can read service answers, historical attachments and persisted retainer checklist", async ({
  page,
  asUser,
  db,
  browser,
  baseURL,
}) => {
  test.setTimeout(120000);
  const client = await asUser("adjoa"),
    second = await browser.newContext(),
    factory = createActorFactory(second, baseURL!),
    freelancer = await factory.asUser("efua"),
    freelancerPage = await second.newPage();
  const contractId = randomUUID(),
    milestoneId = randomUUID(),
    serviceId = randomUUID(),
    firstDelivery = randomUUID();
  const file = {
    path: `${contractId}/${client.id}/${randomUUID()}.pdf`,
    name: "Submitted source records.pdf",
    mime: "application/pdf",
    size: 20,
  };
  const oldFile = {
    path: `${contractId}/${freelancer.id}/${randomUUID()}.pdf`,
    name: "First delivery draft.pdf",
    mime: "application/pdf",
    size: 20,
  };
  try {
    const { data: category, error } = await db
      .from("subcategories")
      .select("id,category_id")
      .limit(1)
      .single();
    expect(error).toBeNull();
    expect(
      (
        await db.from("services").insert({
          id: serviceId,
          freelancer_id: freelancer.id,
          title: "Monthly bookkeeping service",
          category_id: category!.category_id,
          subcategory_id: category!.id,
          billing: "monthly",
          tiers: [
            {
              key: "basic",
              name: "Monthly bookkeeping",
              summary: "Reconcile the monthly accounts",
              price_pesewas: 100000,
              delivery_days: 3,
              revisions: 1,
              features: ["Reconcile accounts"],
            },
          ],
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("contracts").insert({
          id: contractId,
          client_id: client.id,
          freelancer_id: freelancer.id,
          source: "service",
          service_id: serviceId,
          title: "Monthly bookkeeping agreement",
          type: "monthly",
          state: "active",
          platform_fee_bps: 1000,
          processing_fee_bps: 195,
          config_version: 1,
          client_entity_type: "individual",
          monthly: {
            amount_pesewas: 100000,
            deliverables: ["Reconcile accounts", "Prepare report"],
            notice_days: 7,
            cycle_count: 1,
            next_cycle_start_date: "2027-01-01",
            paused_at: null,
            ends_after_cycle: null,
          },
          requirements: {
            questions: [
              {
                id: "name",
                prompt: "What is your business name?",
                type: "text",
                required: true,
              },
              {
                id: "period",
                prompt: "Which reporting period?",
                type: "choice",
                required: true,
                options: ["October", "November"],
              },
              {
                id: "records",
                prompt: "Share your source records",
                type: "file",
                required: true,
              },
            ],
            answers: [
              { id: "name", value: "Akosua Shop" },
              { id: "period", value: "October" },
              { id: "records", value: "", file },
            ],
            delivery_days: 3,
            submitted_at: new Date().toISOString(),
          },
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("milestones").insert({
          id: milestoneId,
          contract_id: contractId,
          seq: 1,
          kind: "cycle",
          title: "November accounts",
          amount_pesewas: 100000,
          state: "submitted",
          checklist: [
            { text: "Reconcile accounts", done: true },
            { text: "Prepare report", done: false },
          ],
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await db
          .from("contracts")
          .update({ current_milestone_id: milestoneId })
          .eq("id", contractId)
      ).error,
    ).toBeNull();
    expect(
      (
        await db.from("deliveries").insert([
          {
            id: firstDelivery,
            contract_id: contractId,
            milestone_id: milestoneId,
            message: "First version of the monthly accounts",
            status: "revision_requested",
            files: [oldFile],
            links: ["https://example.test/first-delivery"],
            created_at: "2026-11-01T12:00:00Z",
          },
          {
            id: randomUUID(),
            contract_id: contractId,
            milestone_id: milestoneId,
            message: "Revised version of the monthly accounts",
            status: "submitted",
            files: [],
            links: [],
            created_at: "2026-11-02T12:00:00Z",
          },
        ])
      ).error,
    ).toBeNull();
    for (const target of [page, freelancerPage]) {
      await target.goto(`/workroom/${contractId}?tab=deliveries`);
      await expect(
        target.getByText("What is your business name?", { exact: true }),
      ).toBeVisible();
      await expect(
        target.getByText("Akosua Shop", { exact: true }),
      ).toBeVisible();
      await expect(target.getByText("October", { exact: true })).toBeVisible();
      await expect(
        target.getByRole("button", { name: file.name, exact: true }),
      ).toBeVisible();
      await expect(target.locator(`a[href*="${file.path}"]`)).toHaveCount(0);
      await target.getByText("Earlier deliveries", { exact: true }).click();
      await expect(
        target.getByRole("button", { name: oldFile.name, exact: true }),
      ).toBeVisible();
      await expect(
        target.getByRole("link", {
          name: "https://example.test/first-delivery",
          exact: true,
        }),
      ).toHaveAttribute("href", "https://example.test/first-delivery");
    }
    const completed = page.getByRole("checkbox", {
        name: "Reconcile accounts",
        exact: true,
      }),
      pending = page.getByRole("checkbox", {
        name: "Prepare report",
        exact: true,
      });
    await expect(completed).toBeChecked();
    await expect(completed).toBeDisabled();
    await expect(pending).not.toBeChecked();
    await expect(pending).toBeDisabled();
  } finally {
    await cleanupRows(client.id, freelancer.id, randomUUID(), contractId);
    await db.from("services").delete().eq("id", serviceId);
    await factory.cleanup();
    await second.close();
  }
});
