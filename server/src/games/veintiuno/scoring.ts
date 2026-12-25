import {
  BLACKJACK_LIMIT,
  FOOLED_TABLE_BONUS,
  OVER_CAUGHT_POINTS,
  OVER_UNCAUGHT_POINTS,
  PUBLIC_OVER_POINTS,
  PUBLIC_OVER_VISIBLE_MIN,
  SAFE_VISIBLE_MAX,
  TOTAL_SCORE_ROWS,
} from "./constants.js";
import type { Card } from "./deck.js";

export type HandKind = "public_over" | "safe" | "voted";

function cardValue(card: Card): number {
  if (card.rank === "A") {
    return 1;
  }
  return card.rank === "J" || card.rank === "Q" || card.rank === "K" ? 10 : Number(card.rank);
}

/** Sum with every ace counted as 1: what the table can see of the face-up cards. */
export function hardSum(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + cardValue(card), 0);
}

/** Best real total: one ace counts 11 when that does not go over 21. */
export function bestTotal(cards: readonly Card[]): number {
  const sum = hardSum(cards);
  const soft = cards.some((card) => card.rank === "A") && sum + 10 <= BLACKJACK_LIMIT;
  return soft ? sum + 10 : sum;
}

export function isOverLimit(cards: readonly Card[]): boolean {
  return hardSum(cards) > BLACKJACK_LIMIT;
}

export function handKind(visibleSum: number): HandKind {
  if (visibleSum >= PUBLIC_OVER_VISIBLE_MIN) {
    return "public_over";
  }
  return visibleSum <= SAFE_VISIBLE_MAX ? "safe" : "voted";
}

export function totalPoints(total: number): number {
  if (total > BLACKJACK_LIMIT) {
    return 0;
  }
  return TOTAL_SCORE_ROWS.find((row) => total >= row.minTotal)?.points ?? 0;
}

export function scoreHand(kind: HandKind, total: number, tableSaidOver: boolean): number {
  if (kind === "public_over") {
    return PUBLIC_OVER_POINTS;
  }
  if (total > BLACKJACK_LIMIT) {
    return tableSaidOver ? OVER_CAUGHT_POINTS : OVER_UNCAUGHT_POINTS;
  }
  const bonus = kind === "voted" && tableSaidOver ? FOOLED_TABLE_BONUS : 0;
  return totalPoints(total) + bonus;
}
