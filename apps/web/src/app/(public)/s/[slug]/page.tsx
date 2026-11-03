import { BoundReportBlockControls } from "@/components/trust/bound";
import { z } from "zod";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDatabase } from "@gigwura/db";
import {
  getPublicService,
  serviceConfig,
} from "@gigwura/server/services/index";
import { readBadges } from "@gigwura/server/kyc/access";
import { PublicService } from "@/components/services/PublicService";
import {
  orderServiceAction,
  quoteServiceAction,
} from "@/server/services/actions";
import {
  fundMilestoneAction,
  cancelFundingAction,
} from "@/server/payments/funding";
import { getSessionUser } from "@/server/auth/session";
export const revalidate = 300;
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params,
    result = await getPublicService(slug);
  if (!result) return {};
  return {
    title: `${result.service.title} | GigWura`,
    description: result.service.description?.slice(0, 160) ?? "",
    openGraph: {
      title: result.service.title,
      description: result.service.description?.slice(0, 160) ?? "",
      type: "website",
    },
    twitter: { card: "summary", title: result.service.title },
  };
}
export default async function ServicePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tier?: string }>;
}) {
  const { slug } = await params,
    query = await searchParams;
  const [result, config, user] = await Promise.all([
    getPublicService(slug),
    serviceConfig(getDatabase()),
    getSessionUser(),
  ]);
  if (!result) notFound();
  const stats = z
    .object({
      rating_avg: z.number().default(0),
      rating_count: z.number().default(0),
      response_time_mins: z.number().nonnegative().nullable().default(null),
    })
    .catch({ rating_avg: 0, rating_count: 0, response_time_mins: null })
    .parse(result.profile.stats);
  return (
    <>
      <PublicService
        id={result.service.id}
        slug={slug}
        draft={result.draft}
        owner={{
          id: result.owner.id,
          name: result.owner.displayName,
          handle: result.profile.handle,
          region: result.profile.region,
          avatarPath: result.owner.avatarPath,
          languages: z
            .array(z.object({ code: z.string() }))
            .catch([])
            .parse(result.profile.languages)
            .map((item) => item.code),
          rating: stats.rating_avg,
          reviewCount: stats.rating_count,
          responseMinutes: stats.response_time_mins,
          badges: readBadges(result.profile.badges).map((b) => b.type),
        }}
        processingFeeBps={config.processingFeeBps}
        noticeDays={config.timers.retainer_notice_days}
        autoApproveDays={config.timers.auto_approve_days}
        initialTier={query.tier ?? "basic"}
        signedIn={!!user && user.status === "active"}
        actions={{
          order: orderServiceAction,
          quote: quoteServiceAction,
          fundMilestoneAction,
          cancelFundingAction,
        }}
        reviews={result.reviews.map((row) => ({
          ...row,
          overall: Number(row.overall),
        }))}
      />
      {user?.status === "active" && user.id !== result.owner.id && (
        <BoundReportBlockControls
          targetType="service"
          targetId={result.service.id}
          userId={result.owner.id}
          name={result.owner.displayName}
        />
      )}
    </>
  );
}
