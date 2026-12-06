/** Extra points per unused round on a correct guess. */
export const BONUS_PER_UNUSED_ROUND = 2;

/** Bonus for guessing in `round` (1-based) of a match with `maxRounds` rounds. */
export function roundBonus(maxRounds: number, round: number): number {
  return BONUS_PER_UNUSED_ROUND * Math.max(0, maxRounds - round);
}
