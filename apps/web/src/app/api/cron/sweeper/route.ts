import { isCronAuthorized } from "@gigwura/server/http/cron-auth";
import { sweep } from "@gigwura/server/scheduler/foundation";
import { createLogger } from "@gigwura/server/log";
import { registerApplicationTasks } from "../../../../server/scheduler/register";
import "../../../../server/notify/configure";
import { configurePayments } from "../../../../server/payments/configure";
export const maxDuration = 15;
export async function POST(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization")))
    return Response.json({ errorKey: "errors.forbidden" }, { status: 401 });
  try {
    configurePayments();
    await registerApplicationTasks();
    return Response.json({ status: "ok", ...(await sweep()) });
  } catch (error) {
    createLogger(crypto.randomUUID())("sweeper.unavailable", { error });
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
