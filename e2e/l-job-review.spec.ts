import { test, expect } from "./fixtures/auth";
import { randomUUID } from "node:crypto";
test("L-JOB client can shortlist, compose a hire offer, and decline with a visible reason", async ({
  page,
  context,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa"),
    clientCookies = await context.cookies();
  const freelancer = await asUser("efua"),
    freelancerCookies = await context.cookies(),
    jobId = randomUUID(),
    proposalId = randomUUID();
  const title = "Organize our monthly bookkeeping records";
  await db.from("jobs").insert({
    id: jobId,
    client_id: client.id,
    title,
    description:
      "Organize our monthly bookkeeping records and deliver a concise report of the records that need attention.",
    category_id: "accounting-finance",
    subcategory_id: "bookkeeping",
    status: "open",
    budget_min_pesewas: 100000,
    budget_max_pesewas: 100000,
    proposal_count: 1,
  });
  await db.from("proposals").insert({
    id: proposalId,
    job_id: jobId,
    client_id: client.id,
    freelancer_id: freelancer.id,
    cover_letter:
      "I can organize the monthly bookkeeping records and provide a clear report based on my experience with local businesses.",
    pricing: {
      kind: "milestones",
      milestones: [{ title: "Monthly records", amount_pesewas: 100000 }],
    },
    fee_preview: { net_pesewas: 90000, platform_fee_bps: 1000 },
    timeline_days: 7,
    freelancer_snapshot: { display_name: "Efua Owusu" },
  });
  try {
    await context.clearCookies();
    await context.addCookies(clientCookies);
    await page.goto(`/jobs/${jobId}`);
    await page.getByRole("button", { name: "Shortlist", exact: true }).click();
    await expect(
      page.getByRole("article").getByText("Shortlisted", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Hire", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Review your offer" }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Amount", exact: true }).first(),
    ).toHaveValue("500.00");
    await page.getByRole("button", { name: "Send offer", exact: true }).click();
    await expect(
      page.getByText("Offer sent. The freelancer can review your terms."),
    ).toBeVisible();
    const { data: offer } = await db
      .from("offers")
      .select("status,terms,id")
      .eq("proposal_id", proposalId)
      .single();
    expect(offer?.status).toBe("sent");
    expect(offer?.terms).toMatchObject({
      type: "milestones",
      milestones: [{ amountPesewas: 50000 }, { amountPesewas: 50000 }],
    });
    await page.getByRole("button", { name: "Decline", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Decline", exact: true })
      .selectOption("timing");
    await page
      .getByRole("button", { name: "Decline", exact: true })
      .last()
      .click();
    await expect(
      page.getByRole("article").getByText("Not selected", { exact: true }),
    ).toBeVisible();
    await expect.poll(async()=>{const result=await db.from("proposals").select("status,decline_reason").eq("id",proposalId).single();return result.data;}).toMatchObject({status:"declined",decline_reason:"timing"});
    await context.clearCookies();
    await context.addCookies(freelancerCookies);
    await page.goto("/proposals?tab=archived");
    await expect(
      page.getByText("The timing doesn't work", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    const offers = await db.from("offers").select("id").eq("job_id", jobId);
    if (offers.data?.length)
      await db
        .from("scheduled_tasks")
        .delete()
        .in(
          "ref_id",
          offers.data.map((o) => o.id),
        );
    await db.from("offers").delete().eq("job_id", jobId);
    await db.from("proposals").delete().eq("job_id", jobId);
    await db.from("scheduled_tasks").delete().eq("ref_id", jobId);
    await db.from("jobs").delete().eq("id", jobId);
    await db
      .from("notification_outbox")
      .delete()
      .in("user_id", [client.id, freelancer.id]);
    await db
      .from("notifications")
      .delete()
      .in("user_id", [client.id, freelancer.id]);
  }
});
