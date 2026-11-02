import { test, expect } from "./fixtures/auth";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../packages/db/src/supabase.types";
async function cleanup(
  db: SupabaseClient<Database>,
  jobIds: string[],
  userIds: string[],
) {
  if (jobIds.length) {
    await db.from("offers").delete().in("job_id", jobIds);
    await db.from("proposals").delete().in("job_id", jobIds);
    await db.from("job_invites").delete().in("job_id", jobIds);
    await db.from("scheduled_tasks").delete().in("ref_id", jobIds);
    await db.from("jobs").delete().in("id", jobIds);
  }
  if (userIds.length) {
    await db.from("notification_outbox").delete().in("user_id", userIds);
    await db.from("notifications").delete().in("user_id", userIds);
    await db.from("proposal_allowances").delete().in("user_id", userIds);
  }
}
test(
  "L-JOB mobile posting from template saves a pending-review job",
  { tag: "@slow-network" },
  async ({ page, asUser, db }) => {
    test.setTimeout(120000);
    const started = Date.now();
    const client = await asUser("adjoa"),
      jobIds: string[] = [];
    try {
      await page.goto("/jobs/new");
      await expect(
        page.getByRole("heading", { name: "Post a job", exact: true }),
      ).toBeVisible();
      await page.getByLabel("Start from a template").selectOption({ index: 1 });
      await expect(
        page.getByLabel("Job title", { exact: true }),
      ).not.toHaveValue("");
      await expect(
        page.getByLabel("Describe the work", { exact: true }),
      ).not.toHaveValue("");
      await page.getByRole("button", { name: "Review", exact: true }).click();
      await page.getByRole("button", { name: "Post job", exact: true }).click();
      await expect(page).toHaveURL(/\/jobs\/[0-9a-f-]+$/);
      const id = page.url().split("/").at(-1)!;
      jobIds.push(id);
      const result = await db
        .from("jobs")
        .select("status,client_id")
        .eq("id", id)
        .single();
      expect(result.data?.status).toBe("pending_review");
      expect(result.data?.client_id).toBe(client.id);
      expect(Date.now() - started).toBeLessThan(120000);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    } finally {
      const extra = await db
        .from("jobs")
        .select("id")
        .eq("client_id", client.id);
      await cleanup(
        db,
        [...new Set([...jobIds, ...(extra.data ?? []).map((r) => r.id)])],
        [client.id],
      );
    }
  },
);
test("L-JOB proposal submission and withdrawal retain server state and allowance", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa"),
    id = randomUUID(),
    users = [client.id];
  const inserted = await db.from("jobs").insert({
    id,
    client_id: client.id,
    title: "Organize our customer support records",
    description:
      "We need a freelancer to organize our customer support records and deliver a clear weekly summary of requests.",
    category_id: "admin-va",
    subcategory_id: "general-va",
    status: "open",
    budget_min_pesewas: 100000,
    budget_max_pesewas: 100000,
    published_at: new Date().toISOString(),
    last_client_activity_at: new Date().toISOString(),
    client_snapshot: {
      display_name: "Adjoa Mensah",
      region: "greater-accra",
    },
  });
  expect(inserted.error).toBeNull();
  try {
    const freelancer = await asUser("efua");
    users.push(freelancer.id);
    await page.goto(`/j/${id}`);
    await expect(
      page.getByRole("heading", { name: "Send a proposal", exact: true }),
    ).toBeVisible();
    await page
      .getByLabel("Your message to the client", { exact: true })
      .fill(
        "I have organized support records for local businesses and will deliver a clear weekly summary your team can use.",
      );
    await expect(
      page.getByText("You'll receive GH₵ 900.00 after the GigWura fee (10%)"),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Send proposal", exact: true })
      .click();
    await expect(page).toHaveURL(/\/proposals$/);
    const { data: proposal } = await db
      .from("proposals")
      .select("id,status,fee_preview")
      .eq("job_id", id)
      .single();
    expect(proposal?.status).toBe("submitted");
    expect(proposal?.fee_preview).toMatchObject({ net_pesewas: 90000 });
    await page
      .getByRole("button", { name: "Withdraw proposal", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Withdraw proposal", exact: true })
      .last()
      .click();
    await expect(page.getByRole("article")).toHaveCount(0);
    const allowance = await db
      .from("proposal_allowances")
      .select("used")
      .eq("user_id", freelancer.id)
      .single();
    expect(allowance.data?.used).toBe(1);
    await page.getByRole("link", { name: "Archived", exact: true }).click();
    await expect(page.getByText("Withdrawn", { exact: true })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await cleanup(db, [id], users);
  }
});
test("L-JOB public feed works at 320px and cap disables submission", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa"),
    id = randomUUID(),
    users = [client.id];
  await db.from("jobs").insert({
    id,
    client_id: client.id,
    title: "Capped administrative work opportunity",
    description:
      "We need a reliable assistant to organize office records and prepare a detailed weekly progress report.",
    category_id: "admin-va",
    subcategory_id: "general-va",
    status: "open",
    proposal_count: 25,
    proposal_cap: 25,
    budget_min_pesewas: 100000,
    budget_max_pesewas: 100000,
    published_at: new Date().toISOString(),
  });
  try {
    const freelancer = await asUser("efua");
    users.push(freelancer.id);
    await page.setViewportSize({ width: 320, height: 780 });
    await page.goto(`/j/${id}`);
    await expect(
      page.getByRole("button", { name: "Send proposal", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByText(
        "This job has reached 25 proposals and isn't taking more.",
        { exact: true },
      ),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.context().clearCookies();
    await page.goto("/jobs/find?category=admin-va");
    await expect(
      page.getByRole("heading", { name: "Find work", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", {
        name: "Capped administrative work opportunity",
      }),
    ).toBeVisible();
    await page.screenshot({
      path: ".local/l-job-feed-320.png",
      fullPage: true,
    });
  } finally {
    await cleanup(db, [id], users);
  }
});
test("L-JOB unfinished local draft survives reload and a saved server draft can be resumed", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa");
  try {
    await page.goto("/jobs/new");
    await page
      .getByLabel("Job title", { exact: true })
      .fill("Bookkeeping for my neighborhood shop");
    await expect
      .poll(() =>
        page.evaluate(
          (id) => localStorage.getItem(`gigwura:job-draft:${id}`),
          client.id,
        ),
      )
      .toContain("Bookkeeping for my neighborhood shop");
    await page.reload();
    await expect(page.getByLabel("Job title", { exact: true })).toHaveValue(
      "Bookkeeping for my neighborhood shop",
    );
    await page
      .getByLabel("Describe the work", { exact: true })
      .fill(
        "Organize the records for my neighborhood shop and prepare a clear summary of monthly sales and costs.",
      );
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const rows = await db
      .from("jobs")
      .select("id,status")
      .eq("client_id", client.id);
    expect(rows.data).toHaveLength(1);
    expect(rows.data?.[0]?.status).toBe("draft");
    await page.goto(`/jobs/${rows.data![0]!.id}/edit`);
    await expect(page.getByLabel("Job title", { exact: true })).toHaveValue(
      "Bookkeeping for my neighborhood shop",
    );
  } finally {
    const rows = await db.from("jobs").select("id").eq("client_id", client.id);
    await cleanup(
      db,
      (rows.data ?? []).map((r) => r.id),
      [client.id],
    );
  }
});
