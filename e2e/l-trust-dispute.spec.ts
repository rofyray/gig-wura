import { test, expect } from "./fixtures/auth";
import { randomUUID } from "node:crypto";
test("L-TRUST participants can respond and attach one extra note while outsiders cannot read", async ({
  page,
  context,
  asUser,
  db,
}) => {
  const client = await asUser("adjoa"),
    clientCookies = await context.cookies();
  const freelancer = await asUser("efua"),
    freelancerCookies = await context.cookies();
  const contractId = randomUUID(),
    milestoneId = randomUUID(),
    disputeId = randomUUID(),
    statement =
      "The delivered records are incomplete and the missing entries affect the agreed reconciliation.";
  const check = (result: { error: unknown }) => {
    expect(result.error).toBeNull();
  };
  check(
    await db
      .from("contracts")
      .insert({
        id: contractId,
        client_id: client.id,
        freelancer_id: freelancer.id,
        source: "custom_offer",
        title: "Trust browser contract",
        type: "milestones",
        state: "in_dispute",
        platform_fee_bps: 1000,
        processing_fee_bps: 195,
        config_version: 1,
        client_entity_type: "individual",
      }),
  );
  check(
    await db
      .from("milestones")
      .insert({
        id: milestoneId,
        contract_id: contractId,
        seq: 1,
        kind: "milestone",
        title: "Reconciliation",
        amount_pesewas: 150000,
        state: "in_dispute",
      }),
  );
  check(
    await db
      .from("disputes")
      .insert({
        id: disputeId,
        contract_id: contractId,
        milestone_id: milestoneId,
        opened_by: client.id,
        against_id: freelancer.id,
        reason_code: "not_as_agreed",
        statement,
        state: "awaiting_response",
        amount_pesewas: 150000,
        target_decision_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      }),
  );
  try {
    await page.goto(`/disputes/${disputeId}`);
    await expect(
      page.getByRole("heading", {
        name: "Waiting for a response",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByLabel("Tell us what happened", { exact: true })
      .fill(
        "The delivered records include every entry supplied to me and I explained the missing source documents.",
      );
    await page.getByRole("button", { name: "Send my response" }).click();
    await expect(
      page.getByRole("heading", { name: "Under review", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "The delivered records include every entry supplied to me and I explained the missing source documents.",
      ),
    ).toBeVisible();
    await page
      .getByLabel("Evidence note", { exact: true })
      .fill("The client confirmed the scope in the Workroom before delivery.");
    await page
      .getByRole("button", { name: "Save evidence", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Add one more evidence note" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await context.clearCookies();
    await context.addCookies(clientCookies);
    await page.goto(`/disputes/${disputeId}`);
    await expect(
      page.getByText(
        "The client confirmed the scope in the Workroom before delivery.",
      ),
    ).toBeVisible();
    const outsider = await asUser("kwame");
    expect(outsider.id).not.toBe(client.id);
    await page.goto(`/disputes/${disputeId}`);
    await expect(page.getByText(statement, { exact: true })).toHaveCount(0);
  } finally {
    await db
      .from("notification_outbox")
      .delete()
      .in("user_id", [client.id, freelancer.id]);
    await db
      .from("notifications")
      .delete()
      .in("user_id", [client.id, freelancer.id]);
    await db.from("disputes").delete().eq("id", disputeId);
    await db.from("milestones").delete().eq("id", milestoneId);
    await db.from("contracts").delete().eq("id", contractId);
    await context.clearCookies();
    await context.addCookies(freelancerCookies);
  }
});
test("L-TRUST guidelines and blocked list work at phone width", async ({
  page,
  asUser,
  db,
}) => {
  const a = await asUser("adjoa"),
    b = await asUser("efua");
  await db.from("blocks").insert({ blocker_id: b.id, blocked_id: a.id });
  try {
    await page.goto("/settings/blocked");
    await expect(
      page.getByRole("heading", { name: "Blocked people" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Unblock", exact: true }).click();
    await expect(page.getByText("You haven't blocked anyone.")).toBeVisible();
    await page.goto("/guidelines");
    await expect(
      page.getByRole("heading", { name: "Community guidelines" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await db.from("blocks").delete().eq("blocker_id", b.id);
  }
});
test("L-TRUST suspension page shows the recorded explanation and wallet link", async ({
  page,
  asUser,
  db,
}) => {
  const user = await asUser("efua");
  await db
    .from("users")
    .update({
      status: "suspended",
      suspension: {
        message:
          "Our team is reviewing reports about your recent account activity.",
        appeal_contact: "support@example.test",
        reason_code: "scam",
      },
    })
    .eq("id", user.id);
  await page.goto("/account/suspended");
  await expect(
    page.getByRole("heading", { name: "Your account is suspended" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Our team is reviewing reports about your recent account activity.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Wallet", exact: true }),
  ).toHaveAttribute("href", "/wallet");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
