import { isCronAuthorized } from "@gigwura/server/http/cron-auth";
export function POST(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization")))
    return Response.json({ errorKey: "errors.forbidden" }, { status: 401 });
  return Response.json({ status: "not_implemented" }, { status: 501 });
}
