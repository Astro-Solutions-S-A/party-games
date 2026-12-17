/**
 * ADR-014 distance thresholds with ADR-020 point values (x5 scale).
 * Single source of truth; the client mirrors it in client/src/games/onda/ondaScale.ts
 * (a server test keeps both in sync).
 */
export const ONDA_SCORE_TIERS: readonly { maxDistance: number; points: number }[] = [
  { maxDistance: 3, points: 20 },
  { maxDistance: 8, points: 15 },
  { maxDistance: 15, points: 10 },
  { maxDistance: 25, points: 5 },
];

export function scoreOndaDistance(distance: number): number {
  const abs = Math.abs(distance);
  for (const tier of ONDA_SCORE_TIERS) {
    if (abs <= tier.maxDistance) return tier.points;
  }
  return 0;
}

/**
 * ADR-014: clue-giver earns the rounded average (Math.round) of guessers' points.
 * Returns 0 when there are no scored guessers.
 */
export function computeClueGiverPoints(guesserPoints: readonly number[]): number {
  if (guesserPoints.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const pts of guesserPoints) {
    sum += pts;
  }
  return Math.round(sum / guesserPoints.length);
}
