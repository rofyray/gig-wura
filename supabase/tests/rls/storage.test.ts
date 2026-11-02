import { afterAll, beforeAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { localClients } from "./harness";
const { admin, anonymous, actor } = localClients();
let owner: Awaited<ReturnType<typeof actor>>,
  partner: typeof owner,
  other: typeof owner,
  ops: typeof owner;
const contract = randomUUID(),
  milestone = randomUUID(),
  dispute = randomUUID(),
  job = randomUUID(),
  service = randomUUID();
const sub = `storage-${randomUUID()}`;
const uploaded: { bucket: string; path: string }[] = [];
async function seed(table: string, value: object) {
  const { error } = await admin.from(table).insert(value);
  if (error) throw error;
}
async function upload(
  client: typeof admin,
  bucket: string,
  prefix: string,
  mime = "application/pdf",
  size = 10,
) {
  const path = `${prefix}/${randomUUID()}.pdf`;
  const result = await client.storage
    .from(bucket)
    .upload(path, new Blob([new Uint8Array(size)], { type: mime }), {
      contentType: mime,
      headers: { Connection: "close" },
    });
  if (!result.error) uploaded.push({ bucket, path });
  return { ...result, path };
}
beforeAll(async () => {
  owner = await actor();
  partner = await actor();
  other = await actor();
  ops = await actor("admin");
  await seed("subcategories", {
    id: sub,
    slug: sub,
    category_id: "accounting-finance",
    name_key: "common.category.accounting",
  });
  await seed("freelancer_profiles", {
    user_id: owner.id,
    handle: `storage-${owner.id.slice(0, 8)}`,
  });
  await seed("services", {
    id: service,
    freelancer_id: owner.id,
    title: "Storage policy test service",
    category_id: "accounting-finance",
    subcategory_id: sub,
    gallery: [{ path: `${service}/test.png`, kind: "image" }],
    tiers: [
      {
        key: "basic",
        name: "Basic",
        summary: "Basic package",
        price_pesewas: 5000,
        delivery_days: 7,
        revisions: 1,
        features: ["Report"],
      },
    ],
  });
  await seed("jobs", {
    id: job,
    client_id: owner.id,
    title: "Storage policy test job",
    category_id: "accounting-finance",
    subcategory_id: sub,
    status: "open",
  });
  await seed("job_invites", {
    job_id: job,
    freelancer_id: partner.id,
    invited_by: owner.id,
    source: "client",
  });
  await seed("contracts", {
    id: contract,
    client_id: owner.id,
    freelancer_id: partner.id,
    source: "custom_offer",
    title: "Test contract",
    type: "milestones",
    platform_fee_bps: 1000,
    processing_fee_bps: 195,
    config_version: 1,
    client_entity_type: "individual",
  });
  await seed("milestones", {
    id: milestone,
    contract_id: contract,
    seq: 1,
    kind: "milestone",
    title: "Test milestone",
    amount_pesewas: 5000,
  });
  await seed("disputes", {
    id: dispute,
    contract_id: contract,
    milestone_id: milestone,
    opened_by: owner.id,
    against_id: partner.id,
    reason_code: "other",
    statement: "Test dispute evidence",
    amount_pesewas: 5000,
    target_decision_at: "2030-01-01T00:00:00Z",
  });
});
afterAll(async () => {
  for (const { bucket, path } of uploaded)
    await admin.storage.from(bucket).remove([path]);
  await admin.from("disputes").delete().eq("id", dispute);
  await admin.from("milestones").delete().eq("id", milestone);
  await admin.from("contracts").delete().eq("id", contract);
  await admin.from("proposals").delete().eq("job_id", job);
  await admin.from("job_invites").delete().eq("job_id", job);
  await admin.from("jobs").delete().eq("id", job);
  await admin.from("services").delete().eq("id", service);
  await admin.from("subcategories").delete().eq("id", sub);
  if (owner)
    await admin
      .from("freelancer_profiles")
      .delete()
      .in("user_id", [owner.id, partner.id]);
  for (const user of [owner, partner, other, ops])
    if (user) await admin.auth.admin.deleteUser(user.id);
});
it("creates exactly the seven buckets with private financial/evidence files and explicit limits", async () => {
  const { data, error } = await admin.storage.listBuckets();
  expect(error).toBeNull();
  for (const name of [
    "avatars",
    "portfolio",
    "service-media",
    "contract-files",
    "job-attachments",
    "credentials",
    "dispute-evidence",
  ]) {
    const bucket = data?.find((b) => b.id === name);
    expect(bucket).toBeDefined();
    expect(bucket?.public).toBe(
      ["avatars", "portfolio", "service-media"].includes(name),
    );
    expect(bucket?.file_size_limit).toBeGreaterThan(0);
    expect(bucket?.allowed_mime_types?.length).toBeGreaterThan(0);
  }
});
it.each(["avatars", "portfolio", "credentials"])(
  "limits %s uploads to the owner's path",
  async (bucket) => {
    const mime = bucket === "avatars" ? "image/png" : "application/pdf";
    expect(
      (await upload(owner.client, bucket, owner.id, mime)).error,
    ).toBeNull();
    expect(
      (await upload(other.client, bucket, owner.id, mime)).error,
    ).not.toBeNull();
    expect(
      (await upload(anonymous, bucket, owner.id, mime)).error,
    ).not.toBeNull();
  },
);
it("keeps credentials readable only through the service role", async () => {
  const file = await upload(owner.client, "credentials", owner.id);
  for (const client of [owner.client, other.client, ops.client, anonymous])
    expect(
      (await client.storage.from("credentials").createSignedUrl(file.path, 60))
        .error,
    ).not.toBeNull();
  expect(
    (await admin.storage.from("credentials").createSignedUrl(file.path, 60))
      .error,
  ).toBeNull();
});
it("allows service media uploads only to a service owned by the caller", async () => {
  expect(
    (await upload(owner.client, "service-media", service)).error,
  ).toBeNull();
  expect(
    (await upload(other.client, "service-media", service)).error,
  ).not.toBeNull();
  expect(
    (await upload(owner.client, "service-media", "malformed-id")).error,
  ).not.toBeNull();
});
it("allows both contract participants to upload and sign downloads but denies outsiders", async () => {
  const file = await upload(owner.client, "contract-files", contract);
  expect(file.error).toBeNull();
  expect(
    (await upload(partner.client, "contract-files", contract)).error,
  ).toBeNull();
  expect(
    (await upload(other.client, "contract-files", contract)).error,
  ).not.toBeNull();
  for (const client of [owner.client, partner.client])
    expect(
      (
        await client.storage
          .from("contract-files")
          .createSignedUrl(file.path, 60)
      ).error,
    ).toBeNull();
  for (const client of [other.client, anonymous, ops.client])
    expect(
      (
        await client.storage
          .from("contract-files")
          .createSignedUrl(file.path, 60)
      ).error,
    ).not.toBeNull();
});
it("lets job owners upload and invitees or proposal authors download private attachments", async () => {
  await admin.from("jobs").update({ status: "draft" }).eq("id", job);
  const file = await upload(
    owner.client,
    "job-attachments",
    `${job}/${owner.id}`,
  );
  await admin.from("jobs").update({ status: "open" }).eq("id", job);
  await seed("freelancer_profiles", {
    user_id: partner.id,
    handle: `job-reader-${partner.id.slice(0, 8)}`,
    published: true,
    application_status: "approved",
    kyc_status: "verified",
  });
  expect(file.error).toBeNull();
  expect(
    (await upload(partner.client, "job-attachments", `${job}/${owner.id}`))
      .error,
  ).not.toBeNull();
  expect(
    (
      await partner.client.storage
        .from("job-attachments")
        .createSignedUrl(file.path, 60)
    ).error,
  ).toBeNull();
  expect(
    (
      await other.client.storage
        .from("job-attachments")
        .createSignedUrl(file.path, 60)
    ).error,
  ).not.toBeNull();
  await seed("proposals", {
    job_id: job,
    client_id: owner.id,
    freelancer_id: other.id,
    cover_letter: "I can help with your bookkeeping and accounting work.",
    pricing: { kind: "monthly", amount_pesewas: 5000 },
    fee_preview: {},
  });
  expect(
    (
      await other.client.storage
        .from("job-attachments")
        .createSignedUrl(file.path, 60)
    ).error,
  ).toBeNull();
});
it("limits dispute evidence to participants and admin reads", async () => {
  const file = await upload(owner.client, "dispute-evidence", dispute);
  expect(file.error).toBeNull();
  expect(
    (await upload(partner.client, "dispute-evidence", dispute)).error,
  ).toBeNull();
  expect(
    (await upload(other.client, "dispute-evidence", dispute)).error,
  ).not.toBeNull();
  for (const client of [owner.client, partner.client, ops.client])
    expect(
      (
        await client.storage
          .from("dispute-evidence")
          .createSignedUrl(file.path, 60)
      ).error,
    ).toBeNull();
  expect(
    (
      await other.client.storage
        .from("dispute-evidence")
        .createSignedUrl(file.path, 60)
    ).error,
  ).not.toBeNull();
});
it("enforces MIME and size limits before storing files", async () => {
  expect(
    (await upload(owner.client, "avatars", owner.id, "text/html")).error,
  ).not.toBeNull();
  expect(
    (await upload(owner.client, "avatars", owner.id, "image/png", 2097153))
      .error,
  ).not.toBeNull();
  expect(
    (
      await upload(
        owner.client,
        "portfolio",
        owner.id,
        "application/pdf",
        3145728,
      )
    ).error,
  ).toBeNull();
  expect(
    (await upload(owner.client, "portfolio", owner.id, "image/png", 2097153))
      .error,
  ).not.toBeNull();
  expect(
    (await upload(owner.client, "portfolio", owner.id, "image/png", 2097152))
      .error,
  ).toBeNull();
  // The final-size trigger also applies to privileged/signed-upload completion.
  expect(
    (await upload(admin, "portfolio", owner.id, "image/png", 2097153)).error,
  ).not.toBeNull();
});
it("denies writes by suspended users", async () => {
  await admin.from("users").update({ status: "suspended" }).eq("id", owner.id);
  expect(
    (await upload(owner.client, "avatars", owner.id, "image/png")).error,
  ).not.toBeNull();
  await admin.from("users").update({ status: "active" }).eq("id", owner.id);
});
