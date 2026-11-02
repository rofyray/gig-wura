import { expect, it } from "vitest";
import { RANKING } from "@gigwura/shared/ranking";
import { rankingScore } from "./ranking";
const now = new Date("2026-11-02T12:00:00Z");
const base = {
  verified: false,
  credential: false,
  lastActivity: now,
  availability: "available",
};
it("publishes weights summing to one and a deterministic Bayesian cold start", () => {
  expect(
    RANKING.rating +
      RANKING.volume +
      RANKING.response +
      RANKING.onTime +
      RANKING.verified +
      RANKING.recency,
  ).toBe(1);
  expect(rankingScore(base, now)).toBeCloseTo(0.535);
  expect(rankingScore(base, now)).toBe(rankingScore(base, now));
});
it("bounds volume, response, recency and bonus with limited availability penalty", () => {
  expect(
    rankingScore(
      {
        ...base,
        verified: true,
        credential: true,
        ratingAvg: 5,
        ratingCount: 10000,
        completedContracts: 500,
        responseTimeMins: 5,
        onTimeRate: 1,
      },
      now,
    ),
  ).toBe(1);
  expect(rankingScore({ ...base, availability: "limited" }, now)).toBeCloseTo(
    0.535 * 0.95,
  );
  expect(
    rankingScore(
      { ...base, responseTimeMins: 1440, lastActivity: new Date("2020-01-01") },
      now,
    ),
  ).toBeCloseTo(0.41);
});
it("weights each independent component against the published cold-start baseline", () => {
  expect(rankingScore({ ...base, completedContracts: 50 }, now)).toBeCloseTo(
    0.735,
  );
  expect(rankingScore({ ...base, responseTimeMins: 60 }, now)).toBeCloseTo(
    0.61,
  );
  expect(rankingScore({ ...base, responseTimeMins: 1440 }, now)).toBeCloseTo(
    0.46,
  );
  expect(rankingScore({ ...base, onTimeRate: 1 }, now)).toBeCloseTo(0.585);
  expect(rankingScore({ ...base, verified: true }, now)).toBeCloseTo(0.635);
  expect(rankingScore({ ...base, credential: true }, now)).toBeCloseTo(0.585);
  expect(
    rankingScore({ ...base, ratingCount: 5, ratingAvg: 1 }, now),
  ).toBeCloseTo(0.395);
  expect(
    rankingScore(
      { ...base, lastActivity: new Date(now.getTime() - 105 * 86400000) },
      now,
    ),
  ).toBeCloseTo(0.51);
});
