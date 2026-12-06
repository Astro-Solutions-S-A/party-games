import { describe, expect, it } from "vitest";
import {
  applyScoreAwards,
  createZeroAwards,
  grantPoints,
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
