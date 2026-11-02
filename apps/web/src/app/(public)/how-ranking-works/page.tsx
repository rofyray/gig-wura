import { getT } from "@/lib/i18n";
import { RANKING } from "@gigwura/shared/ranking";
import { PublicFrame } from "@/components/landing/PublicFrame";
import { publicMetadata } from "@/server/search/queries";
export async function generateMetadata() {
  const t = await getT();
  return publicMetadata(
    t("ranking.title"),
    t("ranking.intro"),
    "/how-ranking-works",
  );
}
export default async function RankingPage() {
  const t = await getT();
  return (
    <PublicFrame>
      <article className="dis-ranking">
        <header className="dis-title">
          <h1>{t("ranking.title")}</h1>
          <p>{t("ranking.intro")}</p>
        </header>
        {[
          "relevance",
          "quality",
          "newcomers",
          "away",
          "filters",
          "improve",
        ].map((k) => (
          <section key={k}>
            <h2>{t(`ranking.${k}.title`)}</h2>
            <p>{t(`ranking.${k}.body`)}</p>
          </section>
        ))}
        <dl className="dis-weights">
          {(
            [
              "rating",
              "volume",
              "response",
              "onTime",
              "verified",
              "recency",
            ] as const
          ).map((k) => (
            <div key={k}>
              <dt>{t(`ranking.weights.${k}`)}</dt>
              <dd>{RANKING[k] * 100}%</dd>
            </div>
          ))}
        </dl>
        <p>
          {t("ranking.weights.explanation", {
            rating: RANKING.rating * 100,
            volume: RANKING.volume * 100,
            response: RANKING.response * 100,
            onTime: RANKING.onTime * 100,
            verified: RANKING.verified * 100,
            recency: RANKING.recency * 100,
            limitedPenalty: Math.round((1 - RANKING.limitedMultiplier) * 100),
            bonus: RANKING.credentialBonus * 100,
            first: RANKING.newFreelancerSlots[0],
            second: RANKING.newFreelancerSlots[1],
          })}
        </p>
      </article>
    </PublicFrame>
  );
}
