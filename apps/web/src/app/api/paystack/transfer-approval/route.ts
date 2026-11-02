import { z } from "zod";
import { validPaystackSignature } from "@gigwura/server/paystack/webhook";
import { approveTransfer } from "@gigwura/server/payouts/service";
export const runtime = "nodejs";
const payload = z.object({
  reference: z.string(),
  amount: z.number().int().positive(),
  recipient: z.object({ recipient_code: z.string() }),
});
export async function POST(request: Request) {
  const raw = new Uint8Array(await request.arrayBuffer());
  if (
    raw.byteLength > 32768 ||
    !validPaystackSignature(raw, request.headers.get("x-paystack-signature"))
  )
    return new Response("rejected", { status: 400 });
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(raw).toString("utf8"));
  } catch {
    return new Response("rejected", { status: 400 });
  }
  const envelope = z.object({ data: z.unknown() }).safeParse(data);
  const parsed = payload.safeParse(
    envelope.success ? envelope.data.data : data,
  );
  if (!parsed.success) return new Response("rejected", { status: 400 });
  const p = parsed.data,
    approved = await approveTransfer(
      p.reference,
      p.amount,
      p.recipient.recipient_code,
    );
  return new Response(approved ? "approved" : "rejected", {
    status: approved ? 200 : 400,
  });
}
