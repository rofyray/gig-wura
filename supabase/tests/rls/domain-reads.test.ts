import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { localClients } from "./harness";

const { actor, admin, anonymous } = localClients();
type Actor = Awaited<ReturnType<typeof actor>>;
let client: Actor, freelancer: Actor, outsider: Actor, operator: Actor;
const rows = new Map<string, { column: string; id: string }>();
const cleanup: { table: string; column: string; id: string }[] = [];
async function seed(
  table: string,
  input: Record<string, unknown>,
  column = "id",
) {
  const id = typeof input[column] === "string" ? input[column] : randomUUID();
  const { error } = await admin.from(table).insert({ ...input, [column]: id });
  if (error) throw error;
  rows.set(table, { column, id });
  cleanup.push({ table, column, id });
  return id;
}
async function read(table: string, identity: typeof admin) {
  const row = rows.get(table)!;
  return identity
    .from(table)
    .select(
      table === "concierge_requests"
        ? "id,client_id,status"
        : table === "jobs"
          ? "id,title,status"
          : "*",
    )
    .eq(row.column, row.id);
}
beforeAll(async () => {
  client = await actor();
  freelancer = await actor();
  outsider = await actor();
  operator = await actor("admin");
  const job = await seed("jobs", {
    client_id: client.id,
    title: "Private draft job",
    category_id: "accounting-finance",
    subcategory_id: "bookkeeping",
  });
  await seed("proposals", {
    job_id: job,
    client_id: client.id,
    freelancer_id: freelancer.id,
    cover_letter:
      "I can prepare the agreed financial report for your business.",
    pricing: { kind: "fixed", amount_pesewas: 5000 },
    fee_preview: {},
  });
  await seed(
    "freelancer_profiles",
    { user_id: freelancer.id, handle: `policy-${freelancer.id.slice(0, 8)}` },
    "user_id",
  );
  await seed("portfolio_items", {
    user_id: freelancer.id,
    title: "Private portfolio item",
  });
  await seed(
    "client_profiles",
    {
      user_id: client.id,
      name: "Private legal name",
      business_name: "Test business",
      entity_type: "company",
      region: "greater-accra",
      links: { private: "private.example.test" },
    },
    "user_id",
  );
  const contract = await seed("contracts", {
    client_id: client.id,
    freelancer_id: freelancer.id,
    source: "custom_offer",
    title: "Policy fixture",
    type: "milestones",
    platform_fee_bps: 1000,
    processing_fee_bps: 195,
    config_version: 1,
    client_entity_type: "company",
  });
  await seed("offers", {
    client_id: client.id,
    freelancer_id: freelancer.id,
    created_by: "client",
    source: "custom_offer",
    terms: {},
    expires_at: "2030-01-01",
    contract_id: contract,
  });
  const milestone = await seed("milestones", {
    contract_id: contract,
    seq: 1,
    kind: "milestone",
    title: "Policy fixture",
    amount_pesewas: 5000,
  });
  await seed("deliveries", {
    contract_id: contract,
    milestone_id: milestone,
    message: "Private delivery",
  });
  await seed("contract_requests", {
    contract_id: contract,
    milestone_id: milestone,
    type: "refund_milestone",
    requested_by: client.id,
    reason_code: "other",
    respond_by: "2030-01-01",
  });
  const payment = await seed("payments", {
    contract_id: contract,
    milestone_id: milestone,
    client_id: client.id,
    freelancer_id: freelancer.id,
    amount_pesewas: 5000,
    processing_fee_pesewas: 100,
    total_pesewas: 5100,
    reference: randomUUID(),
    attempt: 1,
  });
  await seed("refunds", {
    payment_id: payment,
    milestone_id: milestone,
    amount_pesewas: 5000,
    reason: "Policy fixture",
    requested_by: client.id,
  });
  await seed("disputes", {
    contract_id: contract,
    milestone_id: milestone,
    opened_by: client.id,
    against_id: freelancer.id,
    reason_code: "other",
    statement: "Private dispute",
    amount_pesewas: 5000,
    target_decision_at: "2030-01-01",
  });
  const method = await seed("payout_methods", {
    user_id: client.id,
    type: "bank",
    bank_code: "050",
    account_number_masked: "****1234",
    account_number_hash: randomUUID(),
    account_name: "Policy fixture",
    recipient_code: randomUUID(),
  });
  await seed("payouts", {
    user_id: client.id,
    amount_pesewas: 5000,
    payout_method_id: method,
    recipient_code: randomUUID(),
    reference: randomUUID(),
    trigger: "manual",
  });
  await seed("clearing_items", {
    user_id: client.id,
    contract_id: contract,
    milestone_id: milestone,
    amount_pesewas: 4500,
    available_at: "2030-01-01",
  });
  await seed("receipts", {
    user_id: client.id,
    number: randomUUID(),
    kind: "payment",
    counterparty_name: "Policy fixture",
    lines: [],
    total_pesewas: 5100,
    contract_id: contract,
  });
  await seed(
    "proposal_allowances",
    { user_id: client.id, period: "2030-01", limit: 30 },
    "user_id",
  );
  await seed("concierge_requests", {
    client_id: client.id,
    contact: { name: "Policy fixture" },
    need: "Private request",
  });
  const [userA, userB] = [client.id, freelancer.id].sort();
  const conversation = await seed("conversations", {
    kind: "pair",
    user_a: userA,
    user_b: userB,
  });
  await seed("messages", {
    conversation_id: conversation,
    sender_id: freelancer.id,
    body: "Private message",
  });
  await seed("notifications", {
    user_id: client.id,
    type: "message_received",
    title_key: "notif.message_received.title",
    body_key: "notif.message_received.body",
  });
  await seed("reviews", {
    contract_id: contract,
    reviewer_id: client.id,
    reviewee_id: freelancer.id,
    direction: "client_to_freelancer",
    ratings: { quality: 5 },
    overall: 5,
    text: "Private sealed review",
  });
});
afterAll(async () => {
  const conversation = rows.get("conversations");
  if (conversation)
    await admin
      .from("message_reads")
      .delete()
      .eq("conversation_id", conversation.id);
  if (client) await admin.from("reports").delete().eq("reporter_id", client.id);
  for (const row of cleanup.reverse()) {
    const { error } = await admin
      .from(row.table)
      .delete()
      .eq(row.column, row.id);
    if (error) throw error;
  }
  for (const identity of [client, freelancer, outsider, operator]) {
    if (!identity) continue;
    await identity.client.auth.signOut();
    const { error } = await admin.auth.admin.deleteUser(identity.id);
    if (error) throw error;
  }
});

it.each([
  "contracts",
  "offers",
  "milestones",
  "deliveries",
  "contract_requests",
  "payments",
  "refunds",
  "disputes",
  "conversations",
  "messages",
  "proposals",
])(
  "permits both participants to read %s, excludes outsiders, and denies browser writes",
  async (table) => {
    for (const identity of [client, freelancer]) {
      const result = await read(table, identity.client);
      expect(result.error).toBeNull();
      expect(result.data).toHaveLength(1);
    }
    for (const identity of [outsider, operator]) {
      const result = await read(table, identity.client);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([]);
    }
    expect((await read(table, anonymous)).error?.code).toBe("42501");
    const row = rows.get(table)!;
    expect(
      (
        await client.client
          .from(table)
          .update({ id: randomUUID() })
          .eq(row.column, row.id)
      ).error?.code,
    ).toBe("42501");
    expect(
      (await client.client.from(table).delete().eq(row.column, row.id)).error
        ?.code,
    ).toBe("42501");
  },
);
it.each([
  "payout_methods",
  "payouts",
  "clearing_items",
  "receipts",
  "proposal_allowances",
  "concierge_requests",
])(
  "restricts %s to its owner even when another user shares a contract",
  async (table) => {
    const own = await read(table, client.client);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    for (const identity of [freelancer, outsider, operator]) {
      const result = await read(table, identity.client);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([]);
    }
    expect((await read(table, anonymous)).error?.code).toBe("42501");
    const row = rows.get(table)!;
    expect(
      (
        await client.client
          .from(table)
          .update({ [row.column]: row.id })
          .eq(row.column, row.id)
      ).error?.code,
    ).toBe("42501");
  },
);
it("allows only participants to maintain their own read marker", async () => {
  const conversation = rows.get("conversations")!.id;
  const marker = { conversation_id: conversation, user_id: client.id };
  expect(
    (await client.client.from("message_reads").insert(marker)).error,
  ).toBeNull();
  expect(
    (
      await outsider.client
        .from("message_reads")
        .insert({ ...marker, user_id: outsider.id })
    ).error?.code,
  ).toBe("42501");
  expect(
    (await freelancer.client.from("message_reads").insert(marker)).error?.code,
  ).toBe("42501");
  const update = await client.client
    .from("message_reads")
    .update({ last_read_at: "2030-01-01T00:00:00Z" })
    .eq("conversation_id", conversation)
    .select("user_id");
  expect(update.error).toBeNull();
  expect(update.data).toEqual([{ user_id: client.id }]);
  const cross = await freelancer.client
    .from("message_reads")
    .select("*")
    .eq("conversation_id", conversation);
  expect(cross.error).toBeNull();
  expect(cross.data).toEqual([]);
  expect(
    (
      await client.client
        .from("message_reads")
        .update({ user_id: freelancer.id })
        .eq("conversation_id", conversation)
    ).error?.code,
  ).toBe("42501");
});
it("limits notification edits to the owner's read timestamp", async () => {
  const id = rows.get("notifications")!.id;
  expect((await read("notifications", client.client)).data).toHaveLength(1);
  expect((await read("notifications", outsider.client)).data).toEqual([]);
  const update = await client.client
    .from("notifications")
    .update({ read_at: "2030-01-01T00:00:00Z" })
    .eq("id", id)
    .select("id");
  expect(update.data).toEqual([{ id }]);
  expect(
    (
      await client.client
        .from("notifications")
        .update({ params: { forged: true } })
        .eq("id", id)
    ).error?.code,
  ).toBe("42501");
  expect(
    (
      await outsider.client
        .from("notifications")
        .update({ read_at: null })
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([]);
});
it("keeps sealed reviews blind and exposes only published reviews", async () => {
  const id = rows.get("reviews")!.id;
  expect((await read("reviews", client.client)).data).toHaveLength(1);
  for (const identity of [
    anonymous,
    freelancer.client,
    outsider.client,
    operator.client,
  ])
    expect((await read("reviews", identity)).data).toEqual([]);
  expect(
    (
      await client.client
        .from("reviews")
        .update({ status: "published" })
        .eq("id", id)
    ).error?.code,
  ).toBe("42501");
  expect(
    (await admin.from("reviews").update({ status: "published" }).eq("id", id))
      .error,
  ).toBeNull();
  expect((await read("reviews", anonymous)).data).toHaveLength(1);
  expect(
    (await admin.from("reviews").update({ status: "hidden" }).eq("id", id))
      .error,
  ).toBeNull();
  expect((await read("reviews", client.client)).data).toEqual([]);
});
it("routes report creation through the server and never exposes reports directly", async () => {
  const report = {
    reporter_id: client.id,
    target_type: "user",
    target_id: freelancer.id,
    reason_code: "scam",
    details: "Policy fixture",
  };
  expect((await client.client.from("reports").insert(report)).error?.code).toBe(
    "42501",
  );
  expect(
    (await outsider.client.from("reports").insert(report)).error?.code,
  ).toBe("42501");
  for (const identity of [anonymous, client.client, operator.client])
    expect((await identity.from("reports").select("*")).error?.code).toBe(
      "42501",
    );
});
it("projects only public client fields and hides suspended clients", async () => {
  const result = await anonymous
    .from("public_client_cards")
    .select("*")
    .eq("user_id", client.id);
  expect(result.error).toBeNull();
  expect(result.data).toHaveLength(1);
  const card: unknown = result.data?.[0];
  if (!card || typeof card !== "object")
    throw new Error("Expected public client card");
  expect(Object.keys(card).sort()).toEqual(
    [
      "user_id",
      "display_name",
      "avatar_path",
      "business_name",
      "entity_type",
      "region",
      "verified_phone",
      "verified_payment",
      "stats",
    ].sort(),
  );
  expect(JSON.stringify(result.data)).not.toContain("Private legal name");
  expect(
    (
      await client.client
        .from("client_profiles")
        .update({ business_name: "Edited business" })
        .eq("user_id", client.id)
    ).error,
  ).toBeNull();
  expect(
    (
      await client.client
        .from("client_profiles")
        .update({ verified_payment: true })
        .eq("user_id", client.id)
    ).error?.code,
  ).toBe("42501");
  await admin.from("users").update({ status: "suspended" }).eq("id", client.id);
  expect(
    (
      await anonymous
        .from("public_client_cards")
        .select("*")
        .eq("user_id", client.id)
    ).data,
  ).toEqual([]);
});

it("keeps draft jobs private and limits owner edits to the draft state", async () => {
  const id = rows.get("jobs")!.id;
  expect((await read("jobs", client.client)).data).toHaveLength(1);
  expect((await read("jobs", anonymous)).data).toEqual([]);
  expect((await read("jobs", outsider.client)).data).toEqual([]);
  // The projection test suspends this fixture owner; restore it for the state-policy check.
  await admin.from("users").update({ status: "active" }).eq("id", client.id);
  expect(
    (
      await client.client
        .from("jobs")
        .update({ title: "Edited draft" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toHaveLength(1);
  expect(
    (await client.client.from("jobs").update({ status: "open" }).eq("id", id))
      .error?.code,
  ).toBe("42501");
  await admin
    .from("jobs")
    .update({ status: "open", visibility: "public" })
    .eq("id", id);
  expect((await read("jobs", anonymous)).data).toHaveLength(1);
  expect(
    (
      await client.client
        .from("jobs")
        .update({ title: "Forbidden edit" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([]);
});

it("limits freelancer edits and portfolio access to their intended owners", async () => {
  const id = rows.get("portfolio_items")!.id;
  expect(
    (await read("freelancer_profiles", freelancer.client)).data,
  ).toHaveLength(1);
  expect((await read("freelancer_profiles", outsider.client)).data).toEqual([]);
  expect(
    (
      await freelancer.client
        .from("freelancer_profiles")
        .update({ headline: "Updated headline" })
        .eq("user_id", freelancer.id)
    ).error,
  ).toBeNull();
  expect(
    (
      await freelancer.client
        .from("freelancer_profiles")
        .update({ kyc_status: "verified" })
        .eq("user_id", freelancer.id)
    ).error?.code,
  ).toBe("42501");
  expect((await read("portfolio_items", freelancer.client)).data).toHaveLength(
    1,
  );
  expect((await read("portfolio_items", anonymous)).data).toEqual([]);
  expect(
    (
      await outsider.client
        .from("portfolio_items")
        .update({ title: "Forged edit" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([]);
  expect(
    (
      await freelancer.client
        .from("portfolio_items")
        .update({ title: "Owner edit" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toHaveLength(1);
  await admin
    .from("freelancer_profiles")
    .update({ published: true })
    .eq("user_id", freelancer.id);
  expect((await read("portfolio_items", anonymous)).data).toHaveLength(1);
  expect(
    (
      await outsider.client
        .from("portfolio_items")
        .delete()
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([]);
  expect(
    (
      await freelancer.client
        .from("portfolio_items")
        .delete()
        .eq("id", id)
        .select("id")
    ).data,
  ).toHaveLength(1);
});
