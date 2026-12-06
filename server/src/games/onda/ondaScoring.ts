/**
 * ADR-014 tiered proximity scoring on a 0..100 scale:
 * distance <= 3 -> 4 pts, <= 8 -> 3, <= 15 -> 2, <= 25 -> 1, else 0.
 */
export function scoreOndaDistance(distance: number): number {
  const abs = Math.abs(distance);
  if (abs <= 3) return 4;
  if (abs <= 8) return 3;
  if (abs <= 15) return 2;
  if (abs <= 25) return 1;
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
