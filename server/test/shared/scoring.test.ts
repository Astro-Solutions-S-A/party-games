import { describe, expect, it } from "vitest";
import {
  type RankedStandingInput,
  applyScoreAwards,
  createZeroAwards,
  grantPoints,
  rankMatchStandings,
  sortByScoreDesc,
} from "../../src/games/shared/scoring.js";

describe("scoring helpers", () => {
  it("initializes zero awards, grants points to winners, and skips zero-delta applications", () => {
    const awards = createZeroAwards(["p1", "p2", "p3"]);
    expect(Array.from(awards.entries())).toEqual([
      ["p1", 0],
      ["p2", 0],
      ["p3", 0],
    ]);

    grantPoints(awards, ["p1", "p3"], 10);
    grantPoints(awards, ["p3"], 5);
    grantPoints(awards, ["p2"], 0);

    const calls: Array<[string, number]> = [];
    applyScoreAwards(
      {
        awardPoints(sessionId, delta) {
          calls.push([sessionId, delta]);
        },
      },
      awards,
    );

    expect(calls).toEqual([
      ["p1", 10],
      ["p3", 15],
    ]);
  });

  it("sorts players by score descending while preserving order on ties", () => {
    const players = [
      { sessionId: "p1", name: "Ana", score: 10 },
      { sessionId: "p2", name: "Bruno", score: 25 },
      { sessionId: "p3", name: "Carla", score: 10 },
      { sessionId: "p4", name: "Diego", score: 0 },
    ];

    const sorted = sortByScoreDesc(players);
    expect(sorted.map((p) => p.sessionId)).toEqual(["p2", "p1", "p3", "p4"]);
  });
});

describe("rankMatchStandings competition ranking", () => {
  it("handles empty list and single entry", () => {
    expect(rankMatchStandings([])).toEqual([]);
    expect(
      rankMatchStandings([{ sessionId: "p1", name: "Ana", matchPoints: 7, totalPoints: 7 }]),
    ).toEqual([{ sessionId: "p1", name: "Ana", matchPoints: 7, totalPoints: 7, rank: 1 }]);
  });

  it("assigns shared competition ranks for top ties, middle ties, all-zero ties, and negative scores", () => {
    const topTie = rankMatchStandings([
      { sessionId: "p1", name: "Ana", matchPoints: 5, totalPoints: 5 },
      { sessionId: "p2", name: "Bruno", matchPoints: 10, totalPoints: 10 },
      { sessionId: "p3", name: "Carla", matchPoints: 10, totalPoints: 10 },
    ]);
    expect(topTie.map((r) => [r.matchPoints, r.rank])).toEqual([
      [10, 1],
      [10, 1],
      [5, 3],
    ]);

    const midTie = rankMatchStandings([
      { sessionId: "p1", name: "Ana", matchPoints: 10, totalPoints: 10 },
      { sessionId: "p2", name: "Bruno", matchPoints: 5, totalPoints: 5 },
      { sessionId: "p3", name: "Carla", matchPoints: 5, totalPoints: 5 },
      { sessionId: "p4", name: "Diego", matchPoints: 0, totalPoints: 0 },
    ]);
    expect(midTie.map((r) => r.rank)).toEqual([1, 2, 2, 4]);

    const allZero = rankMatchStandings([
      { sessionId: "p1", name: "Ana", matchPoints: 0, totalPoints: 0 },
      { sessionId: "p2", name: "Bruno", matchPoints: 0, totalPoints: 0 },
      { sessionId: "p3", name: "Carla", matchPoints: 0, totalPoints: 0 },
    ]);
    expect(allZero.map((r) => r.rank)).toEqual([1, 1, 1]);

    const negative = rankMatchStandings([
      { sessionId: "p1", name: "Ana", matchPoints: -5, totalPoints: -5 },
      { sessionId: "p2", name: "Bruno", matchPoints: 10, totalPoints: 10 },
      { sessionId: "p3", name: "Carla", matchPoints: -10, totalPoints: -10 },
      { sessionId: "p4", name: "Diego", matchPoints: -5, totalPoints: -5 },
    ]);
    expect(negative.map((r) => [r.matchPoints, r.rank])).toEqual([
      [10, 1],
      [-5, 2],
      [-5, 2],
      [-10, 4],
    ]);
  });
});

describe("rankMatchStandings tie-breaking and immutability", () => {
  it("breaks display order within ties by totalPoints desc, name asc case-insensitively, then sessionId asc", () => {
    const entries: RankedStandingInput[] = [
      { sessionId: "p4", name: "bruno", matchPoints: 10, totalPoints: 20 },
      { sessionId: "p2", name: "Ana", matchPoints: 10, totalPoints: 20 },
      { sessionId: "p1", name: "Ana", matchPoints: 10, totalPoints: 20 },
      { sessionId: "p3", name: "Zoe", matchPoints: 10, totalPoints: 50 },
      { sessionId: "p5", name: "Carlos", matchPoints: 5, totalPoints: 100 },
    ];

    const ranked = rankMatchStandings(entries);
    expect(ranked.map((r) => r.sessionId)).toEqual(["p3", "p1", "p2", "p4", "p5"]);
    // All four players with matchPoints=10 share rank 1; Carlos is rank 5 despite totalPoints=100.
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 1, 1, 5]);
  });

  it("handles omitted names, preserves extra fields, and does not mutate input", () => {
    const first = { sessionId: "p2", matchPoints: 4, totalPoints: 10, tag: "alpha" };
    const second = { sessionId: "p1", matchPoints: 4, totalPoints: 10, tag: "beta" };
    const input = [first, second];

    const ranked = rankMatchStandings(input);
    expect(ranked).toEqual([
      { sessionId: "p1", matchPoints: 4, totalPoints: 10, tag: "beta", rank: 1 },
      { sessionId: "p2", matchPoints: 4, totalPoints: 10, tag: "alpha", rank: 1 },
    ]);
    expect(input).toEqual([first, second]);
    expect("rank" in first).toBe(false);
    expect("rank" in second).toBe(false);
  });
});
