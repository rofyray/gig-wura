import { createClient } from "@/lib/supabase/server";
import { getFundingStatus } from "@gigwura/server/securepay/funding";
import { configurePayments } from "@/server/payments/configure";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ reference: string }> },
) {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return new Response(null, { status: 404 });
  const { reference } = await params;
  if (reference.length > 100) return new Response(null, { status: 404 });
  configurePayments();
  const result = await getFundingStatus(data.user.id, reference);
  return Response.json(result, {
    status: result ? 200 : 404,
    headers: { "Cache-Control": "private, no-store" },
  });
}
