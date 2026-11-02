import { afterAll, expect, it } from "vitest";
import { localClients } from "../../../../supabase/tests/rls/harness";
const clients = localClients();
const created: string[] = [];
afterAll(async () => {
  for (const id of created) await clients.admin.auth.admin.deleteUser(id);
});
it("REST owner projection works while contact, notes, assignment and other owners are denied", async () => {
  const owner = await clients.actor(),
    other = await clients.actor();
  created.push(owner.id, other.id);
  const { data: r, error } = await clients.admin
    .from("concierge_requests")
    .insert({
      client_id: owner.id,
      contact: { email: "private@example.test" },
      need: "Concierge privacy fixture",
      internal_notes: "Ops only",
    })
    .select("id")
    .single();
  expect(error).toBeNull();
  try {
    const own = await owner.client
      .from("concierge_requests")
      .select("id,need,status")
      .eq("id", r!.id);
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);
    for (const column of ["contact", "internal_notes", "assigned_to"]) {
      const result = await owner.client
        .from("concierge_requests")
        .select(column)
        .eq("id", r!.id);
      expect(result.error).not.toBeNull();
    }
    const foreign = await other.client
      .from("concierge_requests")
      .select("id,need")
      .eq("id", r!.id);
    expect(foreign.data).toEqual([]);
    const anonymous = await clients.anonymous
      .from("concierge_requests")
      .select("id")
      .eq("id", r!.id);
    expect(anonymous.error).not.toBeNull();
  } finally {
    await clients.admin.from("concierge_requests").delete().eq("id", r!.id);
  }
});
