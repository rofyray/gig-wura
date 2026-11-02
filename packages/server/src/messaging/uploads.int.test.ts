import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { contracts, createDatabase } from "@gigwura/db";
import { inArray } from "drizzle-orm";
import { localClients } from "../../../../supabase/tests/rls/harness";
import { createContractUploads } from "./uploads";
const url = process.env.DATABASE_URL!;
if (!url || !["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  clients = localClients();
let a: Awaited<ReturnType<typeof clients.actor>>, b: typeof a;
const ids: string[] = [],
  paths = new Set<string>();
const bucket = clients.admin.storage.from("contract-files");
async function upload(path: string, upsert = false) {
  const result = await bucket.upload(path, Buffer.from("%PDF-"), {
    contentType: "application/pdf",
    upsert,
  });
  if (!result.error) paths.add(path);
  return result;
}
beforeAll(async () => {
  [a, b] = await Promise.all([clients.actor(), clients.actor()]);
  for (let i = 0; i < 2; i++) {
    const [row] = await db
      .insert(contracts)
      .values({
        clientId: a.id,
        freelancerId: b.id,
        source: "custom_offer",
        title: "Attachment quota",
        type: "milestones",
        platformFeeBps: 1000,
        processingFeeBps: 195,
        configVersion: 1,
        clientEntityType: "individual",
      })
      .returning({ id: contracts.id });
    ids.push(row!.id);
  }
});
afterAll(async () => {
  if (paths.size) {
    const result = await bucket.remove([...paths]);
    if (result.error) throw result.error;
  }
  if (ids.length) await db.delete(contracts).where(inArray(contracts.id, ids));
  if (a) await clients.admin.auth.admin.deleteUser(a.id);
  if (b) await clients.admin.auth.admin.deleteUser(b.id);
  await close();
});
it("finalizes at most 200 uploads, allows replacement, and prevents cross-contract moves at cap", async () => {
  for (let offset = 0; offset < 199; offset += 10) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(10, 199 - offset) }, (_, index) =>
        upload(
          `${(offset + index) % 2 === 0 ? ids[0]!.toUpperCase() : ids[0]}/${a.id}/${offset + index}.pdf`,
        ),
      ),
    );
    for (const result of batch) expect(result.error).toBeNull();
  }
  const race = await Promise.all([
    upload(`${ids[0]}/${a.id}/race-a.pdf`),
    upload(`${ids[0]!.toUpperCase()}/${a.id}/race-b.pdf`),
  ]);
  expect(race.filter((result) => !result.error)).toHaveLength(1);
  expect((await upload(`${ids[0]}/${a.id}/201.pdf`)).error).not.toBeNull();
  expect(
    (await upload(`${ids[0]!.toUpperCase()}/${a.id}/0.pdf`, true)).error,
  ).toBeNull();
  const source = `${ids[1]}/${a.id}/${randomUUID()}.pdf`;
  expect((await upload(source)).error).toBeNull();
  expect(
    (await bucket.move(source, `${ids[0]!.toUpperCase()}/${a.id}/moved.pdf`))
      .error,
  ).not.toBeNull();
  const previous = `${ids[0]!.toUpperCase()}/${a.id}/0.pdf`,
    renamed = `${ids[0]}/${a.id}/renamed.pdf`;
  expect((await bucket.move(previous, renamed)).error).toBeNull();
  paths.delete(previous);
  paths.add(renamed);
  const uploads = createContractUploads(
    {
      signUpload: () => {
        throw new Error("Must reject before signing");
      },
      signDownload: () => Promise.resolve("unused"),
    },
    db,
  );
  await expect(
    uploads.signContractUpload(a.id, {
      contractId: ids[0]!.toUpperCase(),
      fileName: "over.pdf",
      mime: "application/pdf",
      size: 5,
    }),
  ).rejects.toMatchObject({ code: "VALIDATION" });
});
