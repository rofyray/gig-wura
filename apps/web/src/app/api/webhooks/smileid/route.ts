import { handleKycWebhook } from "@gigwura/server/kyc/http";
export const runtime = "nodejs";
export const maxDuration = 15;
export const POST = handleKycWebhook;
