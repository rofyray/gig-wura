import { exportAudit } from "@gigwura/server/admin/audit";
import { withAdmin } from "../../../../../server/admin/context";
export async function GET() {
  try {
    return new Response(await withAdmin("super", (id) => exportAudit(id)), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="audit-last-90-days.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response(null, { status: 403 });
  }
}
