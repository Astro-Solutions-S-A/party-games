import { shuffleArray } from "../shared/utils.js";
import { SINGLE_DECK_MAX_PLAYERS } from "./constants.js";

export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export const SUITS = ["spades", "hearts", "diamonds", "clubs"] as const;

export type Rank = (typeof RANKS)[number];
export type Suit = (typeof SUITS)[number];

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
}

export function deckCountFor(participants: number): number {
  return participants > SINGLE_DECK_MAX_PLAYERS ? 2 : 1;
}

/**
 * Fresh shuffled deck(s) for one round; cards are dealt from the end.
 * A player can only draw while at 21 or less, so a hand never exceeds 31 counting aces as 1:
 * 8 hands fit in one deck (340) and 16 in two (680), so a round cannot run out of cards.
 */
export function createShuffledDeck(participants: number, random: () => number): Card[] {
  const cards: Card[] = [];
  for (let deck = 0; deck < deckCountFor(participants); deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ rank, suit });
      }
    }
  }
  return shuffleArray(cards, random);
}
