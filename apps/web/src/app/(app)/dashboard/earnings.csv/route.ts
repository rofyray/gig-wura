import { getTranslations } from "next-intl/server";
import { getVerifiedAuthContext } from "@/server/auth/session";
import { withAuthContext } from "@gigwura/server/auth/context";
import { earningsStatement } from "@gigwura/server/dashboard/earnings";
import {
  earningsCsv,
  earningsColumns,
  type EarningsLabels,
} from "@gigwura/server/dashboard/csv";
import { categories } from "@gigwura/shared/categories";
import { DomainError, errorCopyKey } from "@gigwura/shared/errors";
export async function GET(request: Request) {
  const ctx = await getVerifiedAuthContext(),
    t = await getTranslations(),
    headers = {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
  if (!ctx)
    return new Response(t("errors.sessionExpired"), { status: 401, headers });
  try {
    const query = new URL(request.url).searchParams;
    const rows = await withAuthContext(ctx, () =>
      earningsStatement(ctx.userId, {
        from: query.get("from"),
        to: query.get("to"),
      }),
    );
    const labels = Object.fromEntries(
      earningsColumns.map((key) => [key, t(`dashboard.csv.${key}`)]),
    ) as EarningsLabels;
    const csv = earningsCsv(rows, labels, (id) =>
      id && Object.hasOwn(categories, id)
        ? t(categories[id as keyof typeof categories].nameKey)
        : t("dashboard.earnings.uncategorised"),
    );
    return new Response(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="gigwura-earnings.csv"',
      },
    });
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return new Response(t(errorCopyKey(error.code)), {
      status: error.code === "FORBIDDEN" ? 403 : 400,
      headers,
    });
  }
}
