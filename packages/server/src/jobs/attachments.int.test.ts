import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import {
  createDatabase,
  users,
  freelancerProfiles,
  jobs,
  jobInvites,
  proposals,
} from "@gigwura/db";
import { localClients } from "../../../../supabase/tests/rls/harness";
const url = process.env.DATABASE_URL!;
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw new Error("Local database required");
const { db, close } = createDatabase(url),
  clients = localClients();
let owner: Awaited<ReturnType<typeof clients.actor>>,
  freelancer: typeof owner,
  other: typeof owner,
  jobId: string;
const paths: string[] = [];
beforeAll(async () => {
  [owner, freelancer, other] = await Promise.all([
    clients.actor(),
    clients.actor(),
    clients.actor(),
  ]);
  await db.update(users).set({ isClient: true }).where(eq(users.id, owner.id));
  for (const user of [freelancer, other]) {
    await db
      .update(users)
      .set({ isFreelancer: true })
      .where(eq(users.id, user.id));
    await db.insert(freelancerProfiles).values({
      userId: user.id,
      handle: `jobfile-${user.id.slice(0, 18)}`,
      published: true,
      applicationStatus: "approved",
      kycStatus: "verified",
    });
  }
  const [job] = await db
    .insert(jobs)
    .values({
      clientId: owner.id,
      title: "Private job attachment fixture",
      categoryId: "admin-va",
      subcategoryId: "data-spreadsheets",
      status: "open",
      visibility: "invite_only",
    })
    .returning();
  jobId = job!.id;
  await db.insert(jobInvites).values({
    jobId,
    freelancerId: freelancer.id,
    invitedBy: owner.id,
    source: "client",
  });
});
afterAll(async () => {
  if (paths.length)
    await clients.admin.storage.from("job-attachments").remove(paths);
  if (jobId) {
    await db.delete(proposals).where(eq(proposals.jobId, jobId));
    await db.delete(jobInvites).where(eq(jobInvites.jobId, jobId));
    await db.delete(jobs).where(eq(jobs.id, jobId));
  }
  const ids = [owner?.id, freelancer?.id, other?.id].filter(Boolean);
  if (ids.length)
    await db
      .delete(freelancerProfiles)
      .where(inArray(freelancerProfiles.userId, ids));
  for (const id of ids) await clients.admin.auth.admin.deleteUser(id);
  await close();
});
it("only eligible invitee uploads own subtree; client reads; outsiders and foreign paths denied", async () => {
  const path = `${jobId}/${freelancer.id}/${randomUUID()}.pdf`;
  paths.push(path);
  const file = Buffer.from("%PDF-1.4 fixture");
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .upload(path, file, { contentType: "application/pdf" })
    ).error,
  ).toBeNull();
  expect(
    (
      await owner.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).toBeNull();
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).toBeNull();
  expect(
    (
      await other.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).not.toBeNull();
  expect(
    (
      await clients.anonymous.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).not.toBeNull();
  expect(
    (
      await other.client.storage
        .from("job-attachments")
        .upload(`${jobId}/${other.id}/${randomUUID()}.pdf`, file, {
          contentType: "application/pdf",
        })
    ).error,
  ).not.toBeNull();
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .upload(`${jobId}/${owner.id}/${randomUUID()}.pdf`, file, {
          contentType: "application/pdf",
        })
    ).error,
  ).not.toBeNull();
  await db
    .update(freelancerProfiles)
    .set({ published: false })
    .where(eq(freelancerProfiles.userId, freelancer.id));
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .upload(`${jobId}/${freelancer.id}/${randomUUID()}.pdf`, file, {
          contentType: "application/pdf",
        })
    ).error,
  ).not.toBeNull();
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).not.toBeNull();
  await db
    .update(freelancerProfiles)
    .set({ published: true })
    .where(eq(freelancerProfiles.userId, freelancer.id));
  await db.insert(proposals).values({
    jobId,
    clientId: owner.id,
    freelancerId: freelancer.id,
    status: "declined",
    coverLetter:
      "This is an authorized participant fixture covering retained attachment access after a decline.",
    pricing: { kind: "monthly", amount_pesewas: 50000 },
    feePreview: {},
  });
  await db.update(jobs).set({ status: "closed" }).where(eq(jobs.id, jobId));
  expect(
    (
      await freelancer.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).toBeNull();
  expect(
    (
      await owner.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).toBeNull();
  expect(
    (
      await other.client.storage
        .from("job-attachments")
        .createSignedUrl(path, 60)
    ).error,
  ).not.toBeNull();
});
it("client draft uploads cannot impersonate a freelancer path", async () => {
  await db.update(jobs).set({ status: "draft" }).where(eq(jobs.id, jobId));
  const file = Buffer.from("%PDF-1.4 client"),
    path = `${jobId}/${owner.id}/${randomUUID()}.pdf`;
  paths.push(path);
  expect(
    (
      await owner.client.storage
        .from("job-attachments")
        .upload(path, file, { contentType: "application/pdf" })
    ).error,
  ).toBeNull();
  expect(
    (
      await owner.client.storage
        .from("job-attachments")
        .upload(`${jobId}/${other.id}/${randomUUID()}.pdf`, file, {
          contentType: "application/pdf",
        })
    ).error,
  ).not.toBeNull();
});
it("REST public projections exclude private columns and enforce invite visibility and server-owned counters", async () => {
  await db
    .update(jobs)
    .set({ status: "open", visibility: "public" })
    .where(eq(jobs.id, jobId));
  const safe = "id,title,status,proposal_count,proposal_cap";
  expect(
    (await clients.anonymous.from("jobs").select(safe).eq("id", jobId)).data,
  ).toHaveLength(1);
  for (const client of [clients.anonymous, owner.client, freelancer.client]) {
    expect(
      (await client.from("jobs").select("moderation").eq("id", jobId)).error,
    ).not.toBeNull();
    expect(
      (await client.from("jobs").select("attachments").eq("id", jobId)).error,
    ).not.toBeNull();
  }
  expect(
    (
      await owner.client
        .from("jobs")
        .update({ proposal_count: 999, proposal_cap: 999 })
        .eq("id", jobId)
    ).error,
  ).not.toBeNull();
  await db
    .update(jobs)
    .set({ visibility: "invite_only" })
    .where(eq(jobs.id, jobId));
  expect(
    (await clients.anonymous.from("jobs").select(safe).eq("id", jobId)).data,
  ).toHaveLength(0);
  expect(
    (await other.client.from("jobs").select(safe).eq("id", jobId)).data,
  ).toHaveLength(0);
  expect(
    (await freelancer.client.from("jobs").select(safe).eq("id", jobId)).data,
  ).toHaveLength(1);
  expect(
    (
      await other.client
        .from("job_invites")
        .select("job_id")
        .eq("job_id", jobId)
    ).data,
  ).toHaveLength(0);
  expect(
    (
      await freelancer.client
        .from("job_invites")
        .select("job_id")
        .eq("job_id", jobId)
    ).data,
  ).toHaveLength(1);
  expect(
    (await other.client.from("proposals").select("id").eq("job_id", jobId))
      .data,
  ).toHaveLength(0);
  expect(
    (await freelancer.client.from("proposals").select("id").eq("job_id", jobId))
      .data,
  ).toHaveLength(1);
});
