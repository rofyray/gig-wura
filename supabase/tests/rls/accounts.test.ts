import { beforeAll, afterAll, it, expect } from "vitest";
import { localClients } from "./harness";
const clients = localClients();
let owner: Awaited<ReturnType<typeof clients.actor>>,
  other: typeof owner,
  ops: typeof owner;
beforeAll(async () => {
  owner = await clients.actor();
  other = await clients.actor();
  ops = await clients.actor("admin");
});
afterAll(async () => {
  for (const user of [owner, other, ops])
    if (user) {
      await clients.admin.from("blocks").delete().eq("blocker_id", user.id);
      await clients.admin.from("credentials").delete().eq("user_id", user.id);
      await clients.admin
        .from("freelancer_profiles")
        .delete()
        .eq("user_id", user.id);
      await clients.admin.auth.admin.deleteUser(user.id);
    }
});
it("allows own profile reads and denies cross-user reads", async () => {
  const own = await owner.client.from("users").select("id").eq("id", owner.id);
  expect(own.error).toBeNull();
  expect(own.data).toEqual([{ id: owner.id }]);
  const cross = await other.client
    .from("users")
    .select("id")
    .eq("id", owner.id);
  expect(cross.error).toBeNull();
  expect(cross.data).toEqual([]);
});
it("denies anonymous auth predicate RPCs while retaining signed-in access", async () => {
  for (const [name, args] of [
    ["is_admin", {}],
    ["has_admin_scope", { scope: "super" }],
    ["is_suspended", { target: owner.id }],
  ] as const) {
    expect((await clients.anonymous.rpc(name, args)).error?.code).toBe("42501");
    expect((await owner.client.rpc(name, args)).error).toBeNull();
  }
});
it("denies anonymous base profile and ledger access", async () => {
  for (const table of [
    "users",
    "client_profiles",
    "freelancer_profiles",
    "ledger_accounts",
    "kyc_verifications",
    "platform_config",
  ]) {
    const response = await clients.anonymous.from(table).select("*");
    expect(response.error, table).not.toBeNull();
  }
});
it("allows display name update but denies status and verified-role updates", async () => {
  expect(
    (
      await owner.client
        .from("users")
        .update({ display_name: "Updated" })
        .eq("id", owner.id)
    ).error,
  ).toBeNull();
  for (const payload of [
    { status: "suspended" },
    { is_freelancer: true },
    { phone_verified_at: new Date().toISOString() },
  ])
    expect(
      (await owner.client.from("users").update(payload).eq("id", owner.id))
        .error,
    ).not.toBeNull();
});
it("does not let an admin JWT bypass private table grants", async () => {
  expect(
    (await ops.client.from("users").select("id").eq("id", owner.id)).data,
  ).toEqual([]);
  expect(
    (await ops.client.from("ledger_accounts").select("*")).error,
  ).not.toBeNull();
});
it("ignores user metadata claiming admin", async () => {
  await owner.client.auth.updateUser({
    data: { role: "admin", admin_scopes: ["super"] },
  });
  await owner.client.auth.refreshSession();
  const result = await owner.client.rpc("is_admin");
  expect(result.error).toBeNull();
  expect(result.data).toBe(false);
});
it("denies direct rate-limit function calls", async () =>
  expect(
    (
      await owner.client.rpc("consume_rate_limit", {
        bucket_key: "attack",
        capacity: 1000,
        refill_per_sec: 100,
      })
    ).error,
  ).not.toBeNull());
it("restricts credential insertion to safe submitted fields", async () => {
  const payload = {
    user_id: owner.id,
    body: "ICAG",
    member_number: "test-123",
  };
  expect(
    (await owner.client.from("credentials").insert(payload)).error,
  ).toBeNull();
  expect(
    (
      await owner.client
        .from("credentials")
        .insert({ ...payload, status: "verified" })
    ).error,
  ).not.toBeNull();
  expect(
    (await other.client.from("credentials").insert(payload)).error,
  ).not.toBeNull();
});
it("binds credential evidence to the submitter's safe storage path", async () => {
  const payload = {
    user_id: owner.id,
    body: "ICAG",
    member_number: "path-test",
  };
  expect(
    (
      await owner.client.from("credentials").insert({
        ...payload,
        evidence_path: `${owner.id}/credential.pdf`,
      })
    ).error,
  ).toBeNull();
  for (const path of [
    `${other.id}/credential.pdf`,
    `${owner.id}/../credential.pdf`,
    `${owner.id}/./credential.pdf`,
    `${owner.id}//credential.pdf`,
    `${owner.id}/`,
    `${owner.id}/folder\\credential.pdf`,
    `${owner.id}/https:credential.pdf`,
    `${owner.id}/%2e%2e/${other.id}/proof.pdf`,
    `${owner.id}/%2E./${other.id}/proof.pdf`,
    `${owner.id}/%2f${other.id}/proof.pdf`,
    `${owner.id}/proof.pdf?download=other`,
    `${owner.id}/proof.pdf#other`,
    `${owner.id}/\nproof.pdf`,
  ]) {
    const result = await owner.client
      .from("credentials")
      .insert({ ...payload, evidence_path: path });
    expect(result.error?.code, path).toBe("23514");
  }
});
it("prevents block ownership forgery", async () => {
  expect(
    (
      await owner.client
        .from("blocks")
        .insert({ blocker_id: owner.id, blocked_id: other.id })
    ).error,
  ).toBeNull();
  expect(
    (
      await other.client
        .from("blocks")
        .insert({ blocker_id: owner.id, blocked_id: ops.id })
    ).error,
  ).not.toBeNull();
});
it("exposes only published safe freelancer projection", async () => {
  const profile = {
    user_id: owner.id,
    handle: `test-${owner.id.slice(0, 8)}`,
    published: false,
    application: { note: "PRIVATE_ADMIN_NOTE" },
    kyc_status: "verified",
  };
  expect(
    (await clients.admin.from("freelancer_profiles").insert(profile)).error,
  ).toBeNull();
  expect(
    (
      await clients.anonymous
        .from("public_freelancer_profiles")
        .select("*")
        .eq("user_id", owner.id)
    ).data,
  ).toEqual([]);
  await clients.admin
    .from("freelancer_profiles")
    .update({ published: true })
    .eq("user_id", owner.id);
  const read = await clients.anonymous
    .from("public_freelancer_profiles")
    .select("*")
    .eq("user_id", owner.id);
  expect(read.error).toBeNull();
  expect(read.data).toHaveLength(1);
  const row: unknown = read.data?.[0];
  for (const key of [
    "email",
    "phone_e164",
    "application",
    "application_status",
    "kyc_status",
    "kyc_verified_at",
  ])
    expect(row).not.toHaveProperty(key);
  expect(JSON.stringify(row)).not.toContain("PRIVATE_ADMIN_NOTE");
});
it("denies suspended owner writes and removes public visibility", async () => {
  await clients.admin
    .from("users")
    .update({ status: "suspended" })
    .eq("id", owner.id);
  const update = await owner.client
    .from("users")
    .update({ display_name: "Should not persist" })
    .eq("id", owner.id)
    .select("id");
  expect(update.data ?? []).toEqual([]);
  expect(
    (
      await clients.anonymous
        .from("public_freelancer_profiles")
        .select("*")
        .eq("user_id", owner.id)
    ).data,
  ).toEqual([]);
});
