import { z } from "zod";
import { DomainError } from "@gigwura/shared/errors";
import { getSessionUser } from "../../../../server/auth/session";
import { exportDownload } from "../../../../server/users/dataRights";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const input = z
    .strictObject({ id: z.uuid(), token: z.string().regex(/^[a-f0-9]{64}$/) })
    .safeParse({
      ...(await context.params),
      token: new URL(request.url).searchParams.get("token"),
    });
  if (!input.success) return new Response(null, { status: 400, headers });
  try {
    const user = await getSessionUser();
    if (!user) return new Response(null, { status: 401, headers });
    if (user.status !== "active")
      return new Response(null, { status: 403, headers });
    const bytes = await exportDownload(
      user.id,
      input.data.id,
      input.data.token,
    );
    return new Response(
      new Blob([new Uint8Array(bytes)], { type: "application/json" }),
      {
        headers: {
          ...headers,
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="gigwura-data.json"',
        },
      },
    );
  } catch (error) {
    return new Response(null, {
      status: error instanceof DomainError ? 403 : 503,
      headers,
    });
  }
}
