import { getPublicFeeConfig } from "@gigwura/server/securepay/config";
export async function GET() {
  return Response.json(await getPublicFeeConfig(), {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}
