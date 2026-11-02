/** Published ranking weights. Bonus applies before the total is capped at one. */
export const RANKING = {
  rating: 0.4,
  volume: 0.2,
  response: 0.15,
  onTime: 0.1,
  verified: 0.1,
  recency: 0.05,
  credentialBonus: 0.05,
  priorCount: 5,
  priorMean: 4.5,
  limitedMultiplier: 0.95,
  newFreelancerSlots: [4, 9] as const,
} as const;
