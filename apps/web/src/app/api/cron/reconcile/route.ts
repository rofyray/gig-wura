import { isCronAuthorized } from "@gigwura/server/http/cron-auth";
import { reconcilePayments } from "@gigwura/server/securepay/reconcile";
import { getDatabase } from "@gigwura/db";
import { prune } from "@gigwura/server/scheduler/prune";
import { configurePayments } from "../../../../server/payments/configure";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization")))
    return Response.json({ errorKey: "errors.forbidden" }, { status: 401 });
  configurePayments();
  const result = await reconcilePayments();
  await getDatabase().transaction((tx) => prune(tx));
  return Response.json(
    {
      status: "ok",
      mismatches: result.mismatches.length,
      checkedAt: result.checkedAt,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
