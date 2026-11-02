import { z } from "zod";
import { myServiceData } from "@/server/services/queries";
import { changeServiceStatusAction } from "@/server/services/actions";
import { ServiceList } from "@/components/services/ServiceList";
export default async function MyServices() {
  const { rows, config } = await myServiceData();
  return (
    <ServiceList
      max={config.limits.max_published_services}
      change={changeServiceStatusAction}
      rows={rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        slug: row.slug,
        minPricePesewas: row.minPricePesewas,
        moderation: z
          .object({
            note: z.string().optional(),
            reason_codes: z.array(z.string()).optional(),
          })
          .nullable()
          .catch(null)
          .parse(row.moderation),
        stats: z
          .object({
            orders: z.number().optional(),
            rating_avg: z.number().optional(),
            rating_count: z.number().optional(),
          })
          .catch({})
          .parse(row.stats),
      }))}
    />
  );
}
