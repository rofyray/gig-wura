import { afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  createDatabase,
  contracts,
  offers,
  contractRequests,
} from "@gigwura/db";
import { paymentFixture, rolledBack } from "../securepay/fixtures";
import { listNeedsYou } from "./queries";
const url = process.env.DATABASE_URL!;
if (
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  new URL(url).port !== "56322"
)
  throw new Error("NeedsYou tests require the local database");
const { db, close } = createDatabase(url);
afterAll(close);
it.each([undefined, "client", "freelancer"] as const)(
  "excludes expired offers and self-authored requests before the limit (mode %s)",
  async (mode) =>
    rolledBack(db, async (tx) => {
      const f = await paymentFixture(tx);
      const uid = mode === "freelancer" ? f.freelancerId : f.clientId;
      const other = uid === f.clientId ? f.freelancerId : f.clientId;
      await tx
        .update(contracts)
        .set({ state: "completed" })
        .where(eq(contracts.id, f.contract.id));
      const offer = {
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        createdBy:
          mode === "freelancer" ? ("client" as const) : ("freelancer" as const),
        source: "custom_offer" as const,
        terms: {},
      };
      await tx
        .insert(offers)
        .values(
          Array.from({ length: 25 }, () => ({
            ...offer,
            expiresAt: new Date(Date.now() - 86400000),
          })),
        );
      const [eligibleOffer] = await tx
        .insert(offers)
        .values({ ...offer, expiresAt: new Date(Date.now() + 86400000) })
        .returning();
      const request = {
        contractId: f.contract.id,
        type: "cancel_contract" as const,
        reasonCode: "change_of_plan",
        respondBy: new Date(Date.now() + 86400000),
      };
      await tx
        .insert(contractRequests)
        .values(
          Array.from({ length: 25 }, () => ({ ...request, requestedBy: uid })),
        );
      const [eligibleRequest] = await tx
        .insert(contractRequests)
        .values({ ...request, requestedBy: other })
        .returning();
      expect(await listNeedsYou(uid, tx, mode)).toEqual([
        {
          id: eligibleOffer!.id,
          kind: "offer",
          title: "",
          href: `/messages/offers/${eligibleOffer!.id}`,
        },
        {
          id: eligibleRequest!.id,
          kind: "request",
          title: f.contract.title,
          href: `/workroom/${f.contract.id}`,
        },
      ]);
    }),
);
