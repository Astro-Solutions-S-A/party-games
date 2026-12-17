/**
 * La Onda proximity scale (ADR-014 thresholds, ADR-020 point values).
 * Mirrors ONDA_SCORE_TIERS in server/src/games/onda/ondaScoring.ts; a server test
 * (server/test/ondaScale.test.ts) fails if the two drift apart.
 */
export const ONDA_SCORE_TIERS = [
  { maxDistance: 3, points: 20 },
  { maxDistance: 8, points: 15 },
  { maxDistance: 15, points: 10 },
  { maxDistance: 25, points: 5 },
] as const;

/** Points from which a reveal badge is shown as a "good" (success) result. */
export const ONDA_GOOD_GUESS_POINTS = ONDA_SCORE_TIERS[1].points;

/** Compact legend, e.g. "±3: 20 pts · ±8: 15 · ±15: 10 · ±25: 5". */
export const ONDA_ZONE_LEGEND = ONDA_SCORE_TIERS.map((tier, index) =>
  index === 0
    ? `±${tier.maxDistance}: ${tier.points} pts`
    : `±${tier.maxDistance}: ${tier.points}`,
).join(" · ");
