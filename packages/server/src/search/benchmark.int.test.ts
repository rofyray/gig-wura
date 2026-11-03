import { afterAll, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { createDatabase, freelancerProfiles } from "@gigwura/db";
import { rolledBack } from "../securepay/fixtures";
import { searchServices } from "./index";
const url = process.env.DATABASE_URL!;
if (
  !url ||
  new URL(url).port !== "56322" ||
  !["127.0.0.1", "localhost"].includes(new URL(url).hostname)
)
  throw new Error("Local database required");
const { db, close } = createDatabase(url);
afterAll(close);
it(
  "search p95 stays within 150ms across 5,000 matching services",
  async () =>
    rolledBack(db, async (tx) => {
      const id = randomUUID();
      await tx.execute(
        sql`insert into auth.users(id,email) values(${id},${id + "@example.test"})`,
      );
      await tx.insert(freelancerProfiles).values({
        userId: id,
        handle: "bench" + id.replaceAll("-", "").slice(0, 20),
        published: true,
        applicationStatus: "approved",
        kycStatus: "verified",
        rankingScore: ".9",
      });
      await tx.execute(
        sql`insert into services(freelancer_id,status,title,slug,category_id,subcategory_id,gallery,tiers,published_at) select ${id}::uuid,'published','Benchmarkledger bookkeeping package',${id}||'-'||n,'accounting-finance','bookkeeping','[{"path":"fixture.webp","kind":"image"}]'::jsonb,'[{"key":"basic","name":"Basic","summary":"Monthly books","price_pesewas":10000,"delivery_days":7,"revisions":1,"features":["Books"]}]'::jsonb,now() from generate_series(1,5000) n`,
      );
      const samples: number[] = [];
      for (let i = 0; i < 22; i++) {
        const start = performance.now();
        const r = await searchServices(
          {
            q: "benchmarkledger",
            category: "accounting-finance",
            page: (i % 3) + 1,
          },
          tx,
        );
        const elapsed = performance.now() - start;
        expect(r.items).toHaveLength(25);
        if (i >= 2) samples.push(elapsed);
      }
      const p95 = samples.sort((a, b) => a - b)[
        Math.ceil(samples.length * 0.95) - 1
      ]!;
      writeFileSync(
        join(tmpdir(), "l-dis-search-benchmark.json"),
        JSON.stringify({ p95, samples, dataset: 5000 }),
      );
      console.info(
        `L-DIS search 5k p95: ${p95.toFixed(1)}ms (${samples.length} samples)`,
      );
      expect(p95).toBeLessThanOrEqual(150);
    }),
  60000,
);
