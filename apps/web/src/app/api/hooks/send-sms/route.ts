import { createSmsHook } from "@gigwura/server/auth/sendSmsHook";
import messages from "../../../../../messages/en-GH.json";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return createSmsHook({
    secret: process.env.SEND_SMS_HOOK_SECRET ?? "",
    render: (code) => messages.sms.otp.replace("{code}", code),
  })(request);
}
