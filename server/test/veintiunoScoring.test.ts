import { describe, expect, it } from "vitest";
import { type Card, type Rank, createShuffledDeck } from "../src/games/veintiuno/deck.js";
import {
  bestTotal,
  handKind,
  hardSum,
  isOverLimit,
  scoreHand,
  totalPoints,
} from "../src/games/veintiuno/scoring.js";

function hand(...ranks: Rank[]): Card[] {
  return ranks.map((rank) => ({ rank, suit: "spades" }));
}

describe("21 Mentiroso hand math", () => {
  it.each([
    [hand("A", "K"), 11, 21],
    [hand("A", "A"), 2, 12],
    [hand("A", "6"), 7, 17],
    [hand("A", "K", "5"), 16, 16],
    [hand("A", "A", "9"), 11, 21],
    [hand("K", "Q", "J"), 30, 30],
  ])("counts aces as 1 or 11 (%j)", (cards, hard, best) => {
    expect(hardSum(cards)).toBe(hard);
    expect(bestTotal(cards)).toBe(best);
  });

  it("is over only past 21 with aces as 1", () => {
    expect(isOverLimit(hand("A", "K", "Q"))).toBe(false);
    expect(isOverLimit(hand("2", "K", "Q"))).toBe(true);
  });

  it.each([
    [22, 0],
    [21, 20],
    [20, 15],
    [19, 10],
    [18, 5],
    [17, 5],
    [16, 0],
    [4, 0],
  ])("scores a best total of %i with %i points", (total, points) => {
    expect(totalPoints(total)).toBe(points);
  });

  it.each([
    [11, "safe"],
    [12, "voted"],
    [20, "voted"],
    [21, "public_over"],
    [30, "public_over"],
  ])("classifies a visible sum of %i as %s", (visible, kind) => {
    expect(handKind(visible)).toBe(kind);
  });

  it("applies bluff, catch, bonus and public-over points", () => {
    expect(scoreHand("voted", 21, false)).toBe(20);
    expect(scoreHand("voted", 21, true)).toBe(25);
    expect(scoreHand("voted", 14, true)).toBe(5);
    expect(scoreHand("voted", 22, false)).toBe(10);
    expect(scoreHand("voted", 22, true)).toBe(-5);
    expect(scoreHand("safe", 19, false)).toBe(10);
    expect(scoreHand("public_over", 25, false)).toBe(0);
  });

  it("uses one deck up to 8 participants and two above", () => {
    for (const [participants, size] of [[3, 52], [8, 52], [9, 104], [16, 104]]) {
      const deck = createShuffledDeck(participants, Math.random);
      expect(deck).toHaveLength(size);
      expect(new Set(deck.map((c) => `${c.rank}-${c.suit}`)).size).toBe(52);
    }
  });
});
