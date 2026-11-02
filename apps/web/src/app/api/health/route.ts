import { getDatabase } from "@gigwura/db";
import { pingDatabase } from "@gigwura/server/health";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!process.env.DATABASE_URL)
    return Response.json({ status: "unconfigured" }, { status: 503 });
  const started = performance.now();
  try {
    await pingDatabase(getDatabase());
    return Response.json({
      status: "ok",
      databaseMs: Math.round(performance.now() - started),
    });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
