import { processPaystackWebhook } from "@gigwura/server/paystack/webhook";
export const runtime = "nodejs";
export function POST(request: Request) {
  return processPaystackWebhook(request);
}
