import { getDatabase } from "@gigwura/db";
import { pingDatabase } from "@gigwura/server/health";
import { getCronLastRunAgeSeconds } from "@gigwura/server/scheduler/queue";
export const dynamic = "force-dynamic";
export async function GET() {
  if (!process.env.DATABASE_URL)
    return Response.json({ status: "unconfigured" }, { status: 503 });
  const started = performance.now();
  try {
    await pingDatabase(getDatabase());
    const databaseMs = Math.round(performance.now() - started);
    return Response.json({
      status: "ok",
      databaseMs,
      cronLastRunAgeSeconds: await getCronLastRunAgeSeconds(getDatabase()),
    });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
