import { afterAll, beforeAll, expect, it } from "vitest";
import { localClients } from "./harness";
import { serviceTiersForStorage } from "../../../packages/shared/src/schemas/marketplace";

const { admin, actor, anonymous } = localClients();
let owner: Awaited<ReturnType<typeof actor>>;
const gallery = [{ path: "example/cover.png", kind: "image" }];
const tier = {
  key: "basic" as const,
  name: "Basic",
  summary: "A scoped package",
  pricePesewas: 5000,
  deliveryDays: 7,
  revisions: 1,
  features: ["A report"],
};
const valid = serviceTiersForStorage([tier]);
function draft(tiers: unknown = valid, media: unknown = gallery) {
  return {
    freelancer_id: owner.id,
    title: "A service for validation",
    category_id: "accounting-finance",
    subcategory_id: "bookkeeping",
    tiers,
    gallery: media,
  };
}
beforeAll(async () => {
  owner = await actor();
});
afterAll(async () => {
  if (owner)
    await admin.from("services").delete().eq("freelancer_id", owner.id);
  if (owner) await admin.auth.admin.deleteUser(owner.id);
});

it.each(
  [
    [null],
    [{}],
    [{ ...valid[0], price_pesewas: -1 }],
    [{ ...valid[0], price_pesewas: "5000" }],
    [{ ...valid[0], price_pesewas: 1.5 }],
    [{ ...valid[0], price_pesewas: 9007199254740992 }],
    [{ ...valid[0], delivery_days: null }],
    [{ ...valid[0], delivery_days: 61 }],
    [{ ...valid[0], revisions: -1 }],
    [{ ...valid[0], features: [null] }],
    [{ ...valid[0], features: [] }],
    [{ ...valid[0], name: "" }],
    [{ ...valid[0], summary: " ", arbitrary: true }],
    [valid[0], valid[0]],
    [valid[0], { ...valid[0], key: "premium", price_pesewas: 4000 }],
  ].map((tiers) => ({ tiers })),
)("owner cannot persist malformed tiers $tiers", async ({ tiers }) => {
  const inserted = await owner.client.from("services").insert(draft(tiers));
  expect(inserted.error?.code).toBe("23514");
  const created = await owner.client
    .from("services")
    .insert(draft())
    .select("id")
    .single();
  expect(created.error).toBeNull();
  const row = created.data!;
  expect(
    (await owner.client.from("services").update({ tiers }).eq("id", row.id))
      .error?.code,
  ).toBe("23514");
});

it("accepts one, two and three mapped tiers and derives the price after owner edits", async () => {
  const first = await owner.client
    .from("services")
    .insert(draft())
    .select("id,min_price_pesewas")
    .single();
  expect(first.error).toBeNull();
  const row = first.data!;
  expect(first.data?.min_price_pesewas).toBe(5000);
  for (const count of [2, 3]) {
    const tiers = serviceTiersForStorage(
      (["basic", "standard", "premium"] as const)
        .slice(0, count)
        .map((key, i) => ({ ...tier, key, pricePesewas: (i + 1) * 10000 })),
    );
    const updated = await owner.client
      .from("services")
      .update({ tiers })
      .eq("id", row.id)
      .select("min_price_pesewas")
      .single();
    expect(updated.error).toBeNull();
    expect(updated.data?.min_price_pesewas).toBe(10000);
  }
  expect(
    (
      await owner.client
        .from("services")
        .update({ min_price_pesewas: 1 })
        .eq("id", row.id)
    ).error?.code,
  ).toBe("42501");
});

it("allows zero to four draft gallery items but requires media before leaving draft", async () => {
  for (const length of [0, 1, 4, 5]) {
    const media = Array.from({ length }, () => gallery[0]);
    const result = await owner.client
      .from("services")
      .insert(draft(valid, media));
    expect(result.error?.code ?? null).toBe(length === 5 ? "23514" : null);
    const created = await owner.client
      .from("services")
      .insert(draft())
      .select("id")
      .single();
    expect(created.error).toBeNull();
    const row = created.data!;
    const updated = await owner.client
      .from("services")
      .update({ gallery: media })
      .eq("id", row.id);
    expect(updated.error?.code ?? null).toBe(length === 5 ? "23514" : null);
    if (length <= 4) {
      const promoted = await admin
        .from("services")
        .update({ status: "pending_review" })
        .eq("id", row.id);
      expect(promoted.error?.code ?? null).toBe(length === 0 ? "23514" : null);
      if (length > 0) {
        expect(
          (
            await admin
              .from("services")
              .update({ gallery: [] })
              .eq("id", row.id)
          ).error?.code,
        ).toBe("23514");
        expect(
          (
            await admin
              .from("services")
              .update({ gallery: Array.from({ length: 5 }, () => gallery[0]) })
              .eq("id", row.id)
          ).error?.code,
        ).toBe("23514");
      }
    }
  }
});

it("keeps service drafts private and prevents owners from editing published listings", async () => {
  const created = await owner.client
    .from("services")
    .insert(draft())
    .select("id")
    .single<{ id: string }>();
  expect(created.error).toBeNull();
  const id = created.data!.id;
  expect(
    (await anonymous.from("services").select("id").eq("id", id)).data,
  ).toEqual([]);
  expect(
    (
      await owner.client
        .from("services")
        .update({ status: "published" })
        .eq("id", id)
    ).error?.code,
  ).toBe("42501");
  await admin.from("services").update({ status: "published" }).eq("id", id);
  expect(
    (await anonymous.from("services").select("id").eq("id", id)).data,
  ).toEqual([{ id }]);
  expect(
    (
      await owner.client
        .from("services")
        .update({ title: "Forbidden edit" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([]);
  await admin
    .from("services")
    .update({ status: "changes_requested" })
    .eq("id", id);
  expect(
    (
      await owner.client
        .from("services")
        .update({ title: "Allowed correction" })
        .eq("id", id)
        .select("id")
    ).data,
  ).toEqual([{ id }]);
});

it("exposes public service fields without disclosing moderation through REST", async () => {
  const moderation = { note: "Private review evidence", reviewedBy: owner.id };
  const inserted = await admin
    .from("services")
    .insert({ ...draft(), status: "published", moderation })
    .select("id")
    .single<{ id: string }>();
  expect(inserted.error).toBeNull();
  const id = inserted.data!.id;
  for (const client of [anonymous, owner.client]) {
    const safe = await client
      .from("services")
      .select("id,title,tiers,min_price_pesewas")
      .eq("id", id)
      .single();
    expect(safe.error).toBeNull();
    expect(safe.data?.id).toBe(id);
    for (const projection of ["*", "moderation", "id,moderation"]) {
      const restricted = await client
        .from("services")
        .select(projection)
        .eq("id", id);
      expect(restricted.error?.code).toBe("42501");
      expect(restricted.data).toBeNull();
    }
  }
  const privateRead = await admin
    .from("services")
    .select("moderation")
    .eq("id", id)
    .single();
  expect(privateRead.error).toBeNull();
  expect(privateRead.data?.moderation).toEqual(moderation);
});
