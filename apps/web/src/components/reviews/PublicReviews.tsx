import { listReviews } from "@gigwura/server/reviews/index";
import { z } from "zod";
import { trustActions } from "@/server/trust/bindings";
import { ReviewList } from "./ReviewList";
export async function PublicReviews({
  userId,
  page = 1,
}: {
  userId: string;
  page?: number;
}) {
  const rows = await listReviews(userId, page);
  return (
    <ReviewList
      actions={trustActions}
      reviews={rows.map((r) => ({
        ...r,
        reply: z
          .object({ text: z.string() })
          .nullable()
          .catch(null)
          .parse(r.reply),
      }))}
    />
  );
}
