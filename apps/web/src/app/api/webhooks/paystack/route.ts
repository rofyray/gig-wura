import { processPaystackWebhook } from "@gigwura/server/paystack/webhook";
import { configurePayments } from "../../../../server/payments/configure";
export const runtime = "nodejs";
export function POST(request: Request) {
  configurePayments();
  return processPaystackWebhook(request);
}
