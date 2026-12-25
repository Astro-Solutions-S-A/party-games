/** Every tunable number of '21 Mentiroso' (ADR-023). The scoring is not playtested yet. */

export const VEINTIUNO_ROUNDS = { min: 1, max: 5, default: 3 } as const;
export const VEINTIUNO_DRAW_SECONDS = { min: 15, max: 60, default: 30 } as const;
export const VEINTIUNO_VOTE_SECONDS = { min: 10, max: 30, default: 15 } as const;

export const BLACKJACK_LIMIT = 21;
/** A visible sum (aces as 1) up to this value cannot hide a bust: no vote. */
export const SAFE_VISIBLE_MAX = 11;
/** A visible sum from this value on is publicly over: no vote. */
export const PUBLIC_OVER_VISIBLE_MIN = 21;
/** Above this many participants the round uses two decks. */
export const SINGLE_DECK_MAX_PLAYERS = 8;

/** Points by best real total, highest row first; totals below every row score 0. */
export const TOTAL_SCORE_ROWS = [
  { minTotal: 21, points: 20 },
  { minTotal: 20, points: 15 },
  { minTotal: 19, points: 10 },
  { minTotal: 17, points: 5 },
] as const;

/** Extra for a voted hand that was not over while the table said it was. */
export const FOOLED_TABLE_BONUS = 5;
/** A voted hand that was over and was not caught. */
export const OVER_UNCAUGHT_POINTS = 10;
/** A voted hand that was over and was caught by the majority. */
export const OVER_CAUGHT_POINTS = -5;
export const PUBLIC_OVER_POINTS = 0;
export const CORRECT_VOTE_POINTS = 2;
