import { beforeAll, afterAll, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { localClients } from "./harness";
const { admin, actor } = localClients();
let client: Awaited<ReturnType<typeof actor>>,
  a: typeof client,
  b: typeof client;
const id = randomUUID(),
  category = `test-${id}`,
  sub = `test-sub-${id}`;
beforeAll(async () => {
  client = await actor();
  a = await actor();
  b = await actor();
  for (const result of [
    await admin
      .from("categories")
      .insert({
        id: category,
        slug: category,
        name_key: "landing.categories.admin.title",
        description_key: "landing.categories.admin.body",
        icon: "test",
      }),
    await admin
      .from("subcategories")
      .insert({
        id: sub,
        category_id: category,
        slug: sub,
        name_key: "landing.categories.admin.title",
      }),
    await admin
      .from("jobs")
      .insert({
        id,
        client_id: client.id,
        title: "Private test invitation",
        category_id: category,
        subcategory_id: sub,
        status: "open",
        visibility: "invite_only",
      }),
    await admin.from("job_invites").insert([
      {
        job_id: id,
        freelancer_id: a.id,
        invited_by: client.id,
        source: "client",
      },
      {
        job_id: id,
        freelancer_id: b.id,
        invited_by: client.id,
        source: "client",
      },
    ]),
  ])
    if (result.error) throw result.error;
});
afterAll(async () => {
  await admin.from("job_invites").delete().eq("job_id", id);
  await admin.from("jobs").delete().eq("id", id);
  await admin.from("subcategories").delete().eq("id", sub);
  await admin.from("categories").delete().eq("id", category);
  for (const user of [client, a, b])
    if (user) await admin.auth.admin.deleteUser(user.id);
});
it("lets each invitee see the job and only their invitation", async () => {
  for (const user of [a, b]) {
    const result = await user.client
      .from("job_invites")
      .select("freelancer_id")
      .eq("job_id", id);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([{ freelancer_id: user.id }]);
    expect(
      (await user.client.from("jobs").select("id").eq("id", id)).data,
    ).toEqual([{ id }]);
  }
});
it("lets the job owner see both invites", async () => {
  const result = await client.client
    .from("job_invites")
    .select("freelancer_id")
    .eq("job_id", id);
  expect(result.error).toBeNull();
  expect(result.data).toHaveLength(2);
});
