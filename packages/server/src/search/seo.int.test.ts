import { afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import {
  createDatabase,
  freelancerProfiles,
  jobs,
  services,
} from "@gigwura/db";
import { rolledBack } from "../securepay/fixtures";
import { sitemapEntries } from "./seo";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it("sitemaps contain only published profiles/services and public open jobs", async () =>
  rolledBack(db, async (tx) => {
    const id = randomUUID(),
      handle = "seo" + id.replaceAll("-", "").slice(0, 20);
    await tx.execute(
      sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
    );
    await tx.insert(freelancerProfiles).values({
      userId: id,
      handle,
      published: false,
      applicationStatus: "approved",
      kycStatus: "verified",
    });
    const [privateJob] = await tx
      .insert(jobs)
      .values({
        clientId: id,
        title: "Private SEO fixture",
        categoryId: "accounting-finance",
        subcategoryId: "bookkeeping",
        status: "open",
        visibility: "invite_only",
      })
      .returning();
    const [publicJob] = await tx
      .insert(jobs)
      .values({
        clientId: id,
        title: "Public SEO fixture",
        categoryId: "accounting-finance",
        subcategoryId: "bookkeeping",
        status: "open",
        visibility: "public",
      })
      .returning();
    const slug = "seo-" + id;
    await tx.insert(services).values({
      freelancerId: id,
      title: "Draft service SEO fixture",
      slug,
      categoryId: "accounting-finance",
      subcategoryId: "bookkeeping",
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
      gallery: [],
    });
    const paths = (await sitemapEntries(0, tx)).map((x) => x.path);
    expect(paths).toContain("/j/" + publicJob!.id);
    expect(paths).not.toContain("/j/" + privateJob!.id);
    expect(paths).not.toContain("/f/" + handle);
    expect(paths).not.toContain("/s/" + slug);
    expect(paths).toContain("/browse/accounting-finance");
    expect(paths.length).toBeLessThanOrEqual(5000);
  }));
