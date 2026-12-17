import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ONDA_SCORE_TIERS } from "../src/games/onda/ondaScoring.js";

describe("La Onda scale mirror", () => {
  it("keeps the client constant in sync with the server tiers", () => {
    const src = readFileSync(
      new URL("../../client/src/games/onda/ondaScale.ts", import.meta.url),
      "utf8",
    );
    const pairs = [...src.matchAll(/maxDistance:\s*(\d+),\s*points:\s*(\d+)/g)].map((m) => ({
      maxDistance: Number(m[1]),
      points: Number(m[2]),
    }));
    expect(pairs).toEqual(ONDA_SCORE_TIERS);
  });
});
