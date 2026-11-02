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
          (id) => localStorage.getItem(`gigwura:job-draft:v1:${id}:new`),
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

for (const unrelatedDraft of [false, true]) {
  test(`L-JOB posting a resumed draft ${unrelatedDraft ? "preserves an unrelated new-draft alias" : "clears its new-draft alias"}`, async ({
    page,
    asUser,
    db,
  }) => {
    const client = await asUser("adjoa");
    const newKey = `gigwura:job-draft:v1:${client.id}:new`;
    const description =
      "Organize our shop records and prepare a clear summary of monthly sales, costs, and outstanding customer payments.";
    try {
      await page.goto("/jobs/new");
      const title = page.getByLabel("Job title", { exact: true });
      await title.fill("Bookkeeping draft to post after reopening");
      await page
        .getByLabel("Describe the work", { exact: true })
        .fill(description);
      await page
        .getByRole("button", { name: "Save draft", exact: true })
        .click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      const source = await db
        .from("jobs")
        .select("id")
        .eq("client_id", client.id)
        .single();
      expect(source.error).toBeNull();
      const id = source.data!.id;
      await expect
        .poll(() => page.evaluate((key) => localStorage.getItem(key), newKey))
        .toContain(id);
      await page.goto(`/jobs/${id}/edit`);
      let preservedAlias: string | null = null;
      if (unrelatedDraft) {
        // Start a separate draft while keeping the saved job's own mirror.
        await page.evaluate((key) => localStorage.removeItem(key), newKey);
        await page.goto("/jobs/new");
        await title.fill("Another bookkeeping draft still in progress");
        await page
          .getByLabel("Describe the work", { exact: true })
          .fill(description);
        await page
          .getByRole("button", { name: "Save draft", exact: true })
          .click();
        await expect(page.getByText("Saved", { exact: true })).toBeVisible();
        preservedAlias = await page.evaluate(
          (key) => localStorage.getItem(key),
          newKey,
        );
        expect(preservedAlias).toContain(
          "Another bookkeeping draft still in progress",
        );
        await page.goto(`/jobs/${id}/edit`);
      }
      await page.getByRole("button", { name: "Review", exact: true }).click();
      await page.getByRole("button", { name: "Post job", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/jobs/${id}$`));
      expect(
        (await db.from("jobs").select("status").eq("id", id).single()).data
          ?.status,
      ).toBe("pending_review");
      expect(
        await page.evaluate(
          (key) => localStorage.getItem(key),
          `gigwura:job-draft:v1:${client.id}:${id}`,
        ),
      ).toBeNull();
      expect(
        await page.evaluate((key) => localStorage.getItem(key), newKey),
      ).toBe(preservedAlias);
      await page.goto("/jobs/new");
      await expect(title).toHaveValue(
        unrelatedDraft ? "Another bookkeeping draft still in progress" : "",
      );
      await title.fill("A separate bookkeeping draft can be saved");
      await page
        .getByLabel("Describe the work", { exact: true })
        .fill(description);
      await page
        .getByRole("button", { name: "Save draft", exact: true })
        .click();
      await expect
        .poll(
          async () =>
            (
              await db
                .from("jobs")
                .select("id,title,status")
                .eq("client_id", client.id)
                .neq("id", id)
            ).data,
        )
        .toEqual([
          {
            id: expect.any(String),
            title: "A separate bookkeeping draft can be saved",
            status: "draft",
          },
        ]);
    } finally {
      const rows = await db
        .from("jobs")
        .select("id")
        .eq("client_id", client.id);
      await cleanup(
        db,
        (rows.data ?? []).map((row) => row.id),
        [client.id],
      );
    }
  });
}

test("L-JOB saved drafts recover offline edits from their own mirror without replacing a different job", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa");
  try {
    await page.goto("/jobs/new");
    const title = page.getByLabel("Job title", { exact: true });
    await title.fill("Original bookkeeping draft title");
    await page
      .getByLabel("Describe the work", { exact: true })
      .fill(
        "Organize our shop records and prepare a clear summary of monthly sales, costs, and outstanding customer payments.",
      );
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await db.from("jobs").select("id").eq("client_id", client.id)).data
            ?.length,
      )
      .toBe(1);
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    const { data: source } = await db
      .from("jobs")
      .select("id,category_id,subcategory_id,description")
      .eq("client_id", client.id)
      .single();
    const secondId = randomUUID();
    const second = await db.from("jobs").insert({
      id: secondId,
      client_id: client.id,
      title: "A different job kept separate",
      description: source!.description,
      category_id: source!.category_id,
      subcategory_id: source!.subcategory_id,
      status: "draft",
      budget_min_pesewas: 100000,
      budget_max_pesewas: 100000,
    });
    expect(second.error).toBeNull();
    await page.goto(`/jobs/${source!.id}/edit`);
    await page.route("**/*", (route) =>
      route.request().method() === "POST"
        ? route.abort("failed")
        : route.continue(),
    );
    await title.fill("Bookkeeping changed while offline");
    const mirrorKey = `gigwura:job-draft:v1:${client.id}:${source!.id}`;
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), mirrorKey))
      .toContain("Bookkeeping changed while offline");
    await page.reload();
    await expect(title).toHaveValue("Bookkeeping changed while offline");
    await page.goto(`/jobs/${secondId}/edit`);
    await expect(title).toHaveValue("A different job kept separate");
    await page.goto(`/jobs/${source!.id}/edit`);
    await expect(title).toHaveValue("Bookkeeping changed while offline");
    await page.unroute("**/*");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (await db.from("jobs").select("title").eq("id", source!.id).single())
            .data?.title,
      )
      .toBe("Bookkeeping changed while offline");
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            (JSON.parse(localStorage.getItem(key)!) as { dirty: boolean })
              .dirty,
          mirrorKey,
        ),
      )
      .toBe(false);
    await db
      .from("jobs")
      .update({ title: "Newer saved title from another session" })
      .eq("id", source!.id);
    await page.reload();
    await expect(title).toHaveValue("Newer saved title from another session");
  } finally {
    const rows = await db.from("jobs").select("id").eq("client_id", client.id);
    await cleanup(
      db,
      (rows.data ?? []).map((r) => r.id),
      [client.id],
    );
  }
});

test("L-JOB skills preserve typed spaces and commas and cleared timing stays empty after reopening", async ({
  page,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa");
  try {
    await page.goto("/jobs/new");
    await page
      .getByLabel("Job title", { exact: true })
      .fill("Bookkeeping and tax preparation help");
    await page
      .getByLabel("Describe the work", { exact: true })
      .fill(
        "Organize our shop records and prepare a clear summary of monthly sales, costs, and outstanding customer payments.",
      );
    const skills = page.getByLabel("Skills needed", { exact: true });
    await skills.pressSequentially("Microsoft Excel, Tax preparation");
    await expect(skills).toHaveValue("Microsoft Excel, Tax preparation");
    await page
      .getByRole("button", { name: "Budget and timing", exact: true })
      .click();
    const date = page.getByLabel("When should work start?", { exact: true });
    const duration = page.locator('input[type="number"]');
    await date.fill("2030-01-15");
    await duration.fill("30");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await db
              .from("jobs")
              .select("skills,start_by,duration_days")
              .eq("client_id", client.id)
              .single()
          ).data,
      )
      .toMatchObject({
        skills: ["Microsoft Excel", "Tax preparation"],
        start_by: "2030-01-15",
        duration_days: 30,
      });
    const row = await db
      .from("jobs")
      .select("id")
      .eq("client_id", client.id)
      .single();
    await date.fill("");
    await duration.fill("");
    await page.getByRole("button", { name: "Save draft", exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await db
              .from("jobs")
              .select("start_by,duration_days")
              .eq("id", row.data!.id)
              .single()
          ).data,
      )
      .toEqual({ start_by: null, duration_days: null });
    await page.goto(`/jobs/${row.data!.id}/edit`);
    await expect(skills).toHaveValue("Microsoft Excel, Tax preparation");
    await page
      .getByRole("button", { name: "Budget and timing", exact: true })
      .click();
    await expect(date).toHaveValue("");
    await expect(duration).toHaveValue("");
  } finally {
    const rows = await db.from("jobs").select("id").eq("client_id", client.id);
    await cleanup(
      db,
      (rows.data ?? []).map((r) => r.id),
      [client.id],
    );
  }
});
