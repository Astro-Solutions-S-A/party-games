import { shuffleArray } from "../shared/utils.js";

/**
 * Builds a derangement as a single random cycle: every player assigns a number to
 * exactly one other player, every player receives exactly one number, nobody
 * assigns to themselves. Returns Map<assignerId, targetId>.
 */
export function buildDerangement(
  playerIds: readonly string[],
  random: () => number = Math.random,
): Map<string, string> {
  const assignments = new Map<string, string>();
  if (playerIds.length < 2) {
    return assignments;
  }
  const cycle = shuffleArray(playerIds, random);
  for (let i = 0; i < cycle.length; i++) {
    assignments.set(cycle[i], cycle[(i + 1) % cycle.length]);
  }
  return assignments;
}
