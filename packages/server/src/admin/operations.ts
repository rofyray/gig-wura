import "server-only";
import { z } from "zod";
import { getDatabase, type Database, type Transaction } from "@gigwura/db";
import { requireAdminScope } from "../auth/admin";
import {
  createKycService,
  createCredentialService,
  credentialDecisionSchema,
} from "../kyc/index";
import { moderateService } from "../services/index";
import { moderationDecisionSchema } from "../services/validation";
import { adminAction } from "./action";
const reason = z.string().trim().min(10).max(1000);
export function createAdminOperations(
  db: Database | Transaction = getDatabase(),
) {
  return {
    resolveIdentity: adminAction(
      "moderation",
      z.strictObject({
        id: z.uuid(),
        decision: z.enum(["verified", "failed"]),
        reason,
      }),
      async (input, { adminId, tx }) => {
        const result = await createKycService({
          db: tx,
          requireModerator: (id) => requireAdminScope(id, "moderation", tx),
        }).resolveManualReview(adminId, input.id, input.decision, input.reason);
        return {
          result,
          audit: {
            action: "admin.kyc.resolve",
            target: { table: "kyc_verifications", id: input.id },
            after: { status: input.decision },
          },
        };
      },
      { db, requireReason: true },
    ),
    reviewCredential: adminAction(
      "moderation",
      z.strictObject({
        id: z.uuid(),
        decision: credentialDecisionSchema,
        reason,
      }),
      async (input, { adminId, tx }) => {
        const result = await createCredentialService({
          db: tx,
          requireModerator: (id) => requireAdminScope(id, "moderation", tx),
        }).reviewCredential(adminId, input.id, input.decision);
        return {
          result,
          audit: {
            action: "admin.credential.review",
            target: { table: "credentials", id: input.id },
            after: { status: input.decision.status },
          },
        };
      },
      { db, requireReason: true },
    ),
    moderateService: adminAction(
      "moderation",
      z.strictObject({ decision: moderationDecisionSchema, reason }),
      async (input, { adminId, tx }) => {
        const result = await moderateService(adminId, input.decision, tx);
        return {
          result,
          audit: {
            action: "admin.service.moderate",
            target: { table: "services", id: input.decision.serviceId },
            after: { status: result.status },
          },
        };
      },
      { db, requireReason: true },
    ),
  };
}
