import { beforeAll, afterAll, it, expect } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDatabase, users, freelancerProfiles } from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
import {
  saveIdentity,
  checkHandleAvailability,
  identitySchema,
} from "./onboarding";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local tests only");
const connection = createDatabase(url),
  clients = localClients();
let id: string;
beforeAll(async () => {
  const actor = await clients.actor();
  id = actor.id;
  await actor.client.auth.signOut();
});
afterAll(async () => {
  await clients.admin.auth.admin.deleteUser(id);
  await connection.close();
});
it("saves only self identity, requires an owned existing avatar and rejects public contact information", async () => {
  const rollback = new Error("rollback");
  try {
    await connection.db.transaction(async (tx) => {
      await tx.insert(freelancerProfiles).values({
        userId: id,
        handle: `onb-${id.slice(0, 8)}`,
        applicationStatus: "approved",
        published: true,
      });
      await expect(
        saveIdentity(tx, id, { displayName: "Call 0241234567" }),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      await expect(
        saveIdentity(tx, id, {
          displayName: "Ama Nyarko",
          avatarPath: `other/avatar.webp`,
        }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      await expect(
        saveIdentity(tx, id, {
          displayName: "Ama Nyarko",
          avatarPath: `${id}/avatar.webp`,
        }),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      await tx.execute(
        sql`insert into storage.objects(bucket_id,name) values('avatars',${`${id}/avatar.webp`})`,
      );
      await saveIdentity(tx, id, {
        displayName: "Ama Nyarko",
        avatarPath: `${id}/avatar.webp`,
      });
      const [user] = await tx.select().from(users).where(eq(users.id, id));
      expect(user?.displayName).toBe("Ama Nyarko");
      expect(user?.status).toBe("active");
      expect(
        identitySchema.safeParse({ displayName: "Ama Nyarko", avatarPath: "" })
          .success,
      ).toBe(false);
      await expect(
        saveIdentity(tx, id, { displayName: "Ama Nyarko", avatarPath: "" }),
      ).rejects.toMatchObject({ code: "FORBIDDEN" });
      expect(
        identitySchema.safeParse({
          displayName: "Ama Nyarko",
          status: "deleted",
        }).success,
      ).toBe(false);
      expect(
        await checkHandleAvailability(tx, id, `onb-${id.slice(0, 8)}`),
      ).toEqual({ available: true });
      expect(await checkHandleAvailability(tx, id, "admin")).toEqual({
        available: false,
      });
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
});
