import { afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { sql, eq } from "drizzle-orm";
import {
  createDatabase,
  freelancerProfiles,
  users,
  services,
  jobs,
  jobInvites,
  type Transaction,
} from "@gigwura/db";
import { rolledBack } from "../securepay/fixtures";
import { withAuthContext } from "../auth/context";
import {
  searchServices,
  searchFreelancers,
  searchJobs,
  suggest,
} from "./index";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
async function person(tx: Transaction, index = 0, updatedAt = new Date()) {
  const id = randomUUID();
  await tx.execute(
    sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
  );
  await tx
    .update(users)
    .set({ displayName: "Search fixture", isFreelancer: true })
    .where(sql`id=${id}::uuid`);
  await tx.insert(freelancerProfiles).values({
    userId: id,
    handle: "dis" + id.replaceAll("-", "").slice(0, 22),
    headline: "Bookkeeping specialist",
    published: true,
    applicationStatus: "approved",
    kycStatus: "verified",
    categoryIds: ["accounting-finance"],
    region: "greater-accra",
    languages: [{ code: "en" }],
    stats: {
      completed_contracts: index < 3 ? 1 : 8,
      rating_avg: 4.8,
      rating_count: 10,
    },
    rankingScore: String(0.9 - index / 100),
    updatedAt,
  });
  return id;
}
it("filters, typo fallback, public projection and stable exposure pagination", async () =>
  rolledBack(db, async (tx) => {
    const ids = [];
    for (let i = 0; i < 29; i++) {
      const id = await person(tx, i);
      ids.push(id);
      await tx.insert(services).values({
        freelancerId: id,
        title: "Bookkeeping search fixture",
        slug: "dis-" + id,
        categoryId: "accounting-finance",
        subcategoryId: "bookkeeping",
        description: "Monthly books",
        status: i === 28 ? "draft" : "published",
        tiers: [
          {
            key: "basic",
            name: "Basic",
            summary: "Monthly books",
            price_pesewas: 10000,
            delivery_days: 7,
            revisions: 1,
            features: ["Books"],
          },
        ],
        minPricePesewas: 10000,
        gallery: [{ kind: "image", path: "fixture.webp" }],
        publishedAt: new Date(),
      });
    }
    const first = await searchServices(
      {
        q: "bookeeping",
        region: "greater-accra",
        minPrice: 9000,
        maxPrice: 11000,
        maxDelivery: 7,
      },
      tx,
    );
    expect(first.items).toHaveLength(25);
    expect(first.hasMore).toBe(true);
    expect(first.items[3]!.newcomer).toBe(true);
    expect(first.items[8]!.newcomer).toBe(true);
    const second = await searchServices(
      {
        q: "bookeeping",
        region: "greater-accra",
        minPrice: 9000,
        maxPrice: 11000,
        maxDelivery: 7,
        page: 2,
      },
      tx,
    );
    expect(second.items).toHaveLength(3);
    expect(
      new Set([...first.items, ...second.items].map((x) => x.id)).size,
    ).toBe(28);
    expect(JSON.stringify(first)).not.toMatch(
      /email|application|kyc_status|phone|internal/,
    );
    expect(
      (await searchServices({ q: "bookeeping", maxDelivery: 3 }, tx)).items,
    ).toHaveLength(0);
    expect(
      (await searchServices({ q: "bookeeping", maxPrice: 9999 }, tx)).items,
    ).toHaveLength(0);
    expect(
      (
        await searchFreelancers(
          { q: "bookeeping", region: "greater-accra" },
          tx,
        )
      ).items.length,
    ).toBeGreaterThan(0);
    expect((await suggest("bookeeping", tx)).length).toBeGreaterThan(0);
  }));
it("invite-only jobs require verified active identity and the matching invitation", async () =>
  rolledBack(db, async (tx) => {
    const client = await person(tx),
      viewer = await person(tx),
      other = await person(tx);
    const [job] = await tx
      .insert(jobs)
      .values({
        clientId: client,
        title: "Private bookkeeping fixture",
        categoryId: "accounting-finance",
        subcategoryId: "bookkeeping",
        status: "open",
        visibility: "invite_only",
      })
      .returning();
    await tx.insert(jobInvites).values({
      jobId: job!.id,
      freelancerId: viewer,
      invitedBy: client,
      source: "client",
    });
    expect(
      (await searchJobs({ q: "Private bookkeeping fixture" }, null, tx)).items,
    ).toHaveLength(0);
    await expect(searchJobs({}, viewer, tx)).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
    });
    const run = (id: string) =>
      withAuthContext(
        {
          userId: id,
          sessionId: randomUUID(),
          amr: [],
          emailVerified: true,
          phoneVerified: true,
          appMetadata: {},
        },
        () => searchJobs({ q: "Private bookkeeping fixture" }, id, tx),
      );
    expect((await run(viewer)).items.map((x) => x.id)).toContain(job!.id);
    expect((await run(other)).items).toHaveLength(0);
  }));
it("ranking-only updates preserve real profile activity timestamps", async () =>
  rolledBack(db, async (tx) => {
    const before = new Date("2025-01-01T00:00:00Z");
    const id = await person(tx, 0, before);
    const { recomputeRanking } = await import("./index");
    await recomputeRanking(id, tx);
    await recomputeRanking(id, tx);
    const [same] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, id));
    expect(same!.updatedAt.toISOString()).toBe(before.toISOString());
    await tx
      .update(freelancerProfiles)
      .set({ headline: "Updated bookkeeping headline" })
      .where(eq(freelancerProfiles.userId, id));
    const [updated] = await tx
      .select()
      .from(freelancerProfiles)
      .where(eq(freelancerProfiles.userId, id));
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(before.getTime());
  }));
it("applies every public marketplace filter without weakening the common visibility scope", async () =>
  rolledBack(db, async (tx) => {
    const id = await person(tx, 10);
    await tx
      .update(freelancerProfiles)
      .set({
        region: "ashanti",
        languages: [{ code: "tw" }],
        badges: [{ type: "icag_member" }],
        availability: { status: "limited" },
        projectFromPesewas: 20000,
        headline: "Filtermatrix bookkeeping expert",
      })
      .where(eq(freelancerProfiles.userId, id));
    await tx.insert(services).values({
      freelancerId: id,
      title: "Filtermatrix bookkeeping package",
      slug: "matrix-" + id,
      categoryId: "accounting-finance",
      subcategoryId: "bookkeeping",
      billing: "monthly",
      status: "published",
      gallery: [{ kind: "image", path: "fixture.webp" }],
      tiers: [
        {
          key: "basic",
          name: "Basic",
          summary: "Monthly books",
          price_pesewas: 20000,
          delivery_days: 3,
          revisions: 1,
          features: ["Books"],
        },
      ],
    });
    const query = {
      q: "filtermatrix",
      category: "accounting-finance",
      sub: "bookkeeping",
      minPrice: 20000,
      maxPrice: 20000,
      maxDelivery: 3,
      minRating: 4,
      verified: true,
      badge: "icag_member",
      language: "tw" as const,
      region: "ashanti" as const,
      billing: "monthly" as const,
    };
    expect((await searchServices(query, tx)).items).toHaveLength(1);
    for (const negative of [
      { category: "digital-marketing" },
      { sub: "tax" },
      { minPrice: 20001, maxPrice: 30000 },
      { maxPrice: 19999, minPrice: 0 },
      { maxDelivery: 1 },
      { minRating: 5 },
      { badge: "acca" },
      { language: "en" as const },
      { region: "greater-accra" as const },
      { billing: "one_off" as const },
      { available: true },
    ])
      expect(
        (await searchServices({ ...query, ...negative }, tx)).items,
      ).toHaveLength(0);
    expect(
      (
        await searchFreelancers(
          {
            q: "filtermatrix",
            region: "ashanti",
            language: "tw",
            badge: "icag_member",
            minPrice: 20000,
            maxPrice: 20000,
          },
          tx,
        )
      ).items,
    ).toHaveLength(1);
    await tx
      .update(freelancerProfiles)
      .set({ availability: { status: "away" } })
      .where(eq(freelancerProfiles.userId, id));
    expect((await searchServices(query, tx)).items).toHaveLength(0);
    expect(await suggest("filtermatrix", tx)).toHaveLength(0);
    expect(
      (await searchServices({ q: "');drop table services;--" }, tx)).items,
    ).toHaveLength(0);
  }));
it("normalizes malformed owner-written language JSON before public projections", async () =>
  rolledBack(db, async (tx) => {
    const id = await person(tx);
    const headline = "Languages" + id.replaceAll("-", "");
    await tx
      .update(freelancerProfiles)
      .set({ headline })
      .where(eq(freelancerProfiles.userId, id));
    await tx.insert(services).values({
      freelancerId: id,
      title: headline,
      gallery: [{ kind: "image", path: "fixture.webp" }],
      slug: "languages-" + id,
      categoryId: "accounting-finance",
      subcategoryId: "bookkeeping",
      status: "published",
      tiers: [
        {
          key: "basic",
          name: "Basic",
          summary: "Books",
          price_pesewas: 10000,
          delivery_days: 7,
          revisions: 1,
          features: ["Books"],
        },
      ],
    });
    const cases = [
      { raw: {}, expected: [] },
      { raw: null, expected: [] },
      { raw: "en", expected: [] },
      {
        raw: [
          null,
          "en",
          1,
          [],
          {},
          { code: 1 },
          { code: "invalid" },
          { code: "en", level: {} },
          { code: "tw", level: "Fluent", private: "hidden" },
        ],
        expected: [{ code: "en" }, { code: "tw", level: "Fluent" }],
      },
    ];
    for (const { raw, expected } of cases) {
      await tx.execute(
        sql`select set_config('request.jwt.claims',${JSON.stringify({ sub: id, role: "authenticated" })},true)`,
      );
      await tx.execute(sql`set local role authenticated`);
      const changed = await tx.execute(
        sql`update public.freelancer_profiles set languages=${JSON.stringify(raw)}::jsonb where user_id=${id}::uuid returning user_id`,
      );
      expect(changed).toHaveLength(1);
      await tx.execute(sql`reset role`);
      await tx.execute(sql`set local role service_role`);
      expect(
        (await searchFreelancers({ q: headline }, tx)).items[0]?.languages,
      ).toEqual(expected);
      expect(
        (await searchServices({ q: headline }, tx)).items[0]?.freelancer
          .languages,
      ).toEqual(expected);
      const { publicFreelancerCards } = await import("./index");
      expect((await publicFreelancerCards([id], tx))[0]?.languages).toEqual(
        expected,
      );
      await tx.execute(sql`reset role`);
    }
  }));

it("projects the selected service and freelancer pages without changing price order, ownership or newcomer placement", async () =>
  rolledBack(db, async (tx) => {
    const query = "pageprojection" + randomUUID().replaceAll("-", "");
    const expected: {
      id: string;
      serviceId: string;
      price: number;
      name: string;
    }[] = [];
    for (let index = 0; index < 30; index++) {
      const id = await person(tx, index),
        price = 10000 + index * 100,
        name = `Projection person ${index}`;
      await tx.update(users).set({ displayName: name }).where(eq(users.id, id));
      await tx
        .update(freelancerProfiles)
        .set({ headline: query, projectFromPesewas: price })
        .where(eq(freelancerProfiles.userId, id));
      const [service] = await tx
        .insert(services)
        .values({
          freelancerId: id,
          title: query,
          slug: "projection-" + id,
          categoryId: "accounting-finance",
          subcategoryId: "bookkeeping",
          status: "published",
          gallery: [{ kind: "image", path: "fixture.webp" }],
          tiers: [
            {
              key: "basic",
              name: "Basic",
              summary: "Books",
              price_pesewas: price,
              delivery_days: 7,
              revisions: 1,
              features: ["Books"],
            },
          ],
          publishedAt: new Date(),
        })
        .returning({ id: services.id });
      expected.push({ id, serviceId: service!.id, price, name });
    }
    const servicePages = await Promise.all(
      [1, 2].map((page) =>
        searchServices({ q: query, sort: "price_low", page }, tx),
      ),
    );
    expect(
      servicePages.map((page) => [page.items.length, page.hasMore]),
    ).toEqual([
      [25, true],
      [5, false],
    ]);
    expect(
      servicePages
        .flatMap((page) => page.items)
        .map((row) => ({
          id: row.freelancer.id,
          serviceId: row.id,
          price: row.price,
          name: row.freelancer.name,
        })),
    ).toEqual(expected);
    expect(
      servicePages.flatMap((page) => page.items).every((row) => !row.newcomer),
    ).toBe(true);
    const peoplePages = await Promise.all(
      [1, 2].map((page) =>
        searchFreelancers({ q: query, sort: "price_low", page }, tx),
      ),
    );
    expect(
      peoplePages
        .flatMap((page) => page.items)
        .map((row) => ({ id: row.id, price: row.price, name: row.name })),
    ).toEqual(expected.map(({ id, price, name }) => ({ id, price, name })));
    const relevance = await Promise.all(
      [1, 2].map((page) => searchFreelancers({ q: query, page }, tx)),
    );
    expect(relevance[0]!.items[3]!.newcomer).toBe(true);
    expect(relevance[0]!.items[8]!.newcomer).toBe(true);
    expect(
      new Set(relevance.flatMap((page) => page.items).map((row) => row.id))
        .size,
    ).toBe(30);
    expect(JSON.stringify(servicePages)).not.toMatch(
      /email|application|kyc_status|phone|internal/,
    );
  }));
