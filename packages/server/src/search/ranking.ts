import { RANKING as W } from "@gigwura/shared/ranking";
export interface RankingInput {
  ratingAvg?: number | undefined;
  ratingCount?: number | undefined;
  completedContracts?: number | undefined;
  responseTimeMins?: number | undefined;
  onTimeRate?: number | undefined;
  verified: boolean;
  credential: boolean;
  lastActivity: Date;
  availability: string;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function rankingScore(
  v: RankingInput,
  now = new Date(),
  platformMean = W.priorMean as number,
) {
  const n = Math.max(0, v.ratingCount ?? 0);
  const rating =
    (W.priorCount * platformMean + n * (v.ratingAvg ?? platformMean)) /
    (W.priorCount + n);
  const days = Math.max(
    0,
    (now.getTime() - v.lastActivity.getTime()) / 86400000,
  );
  const score =
    W.rating * clamp(rating / 5) +
    W.volume *
      clamp(Math.log1p(Math.max(0, v.completedContracts ?? 0)) / Math.log(51)) +
    W.response *
      (v.responseTimeMins === undefined
        ? 0.5
        : clamp((1440 - v.responseTimeMins) / 1380)) +
    W.onTime * clamp(v.onTimeRate ?? 0.5) +
    W.verified * Number(v.verified) +
    W.credentialBonus * Number(v.credential) +
    W.recency * clamp((180 - days) / 150);
  return (
    clamp(score) * (v.availability === "limited" ? W.limitedMultiplier : 1)
  );
}
