export interface ScoreAwardTarget {
  awardPoints(sessionId: string, delta: number): void;
}

export interface ScoredPlayer {
  readonly sessionId: string;
  readonly name: string;
  readonly score: number;
}

/**
 * Initializes a round award map with 0 points for every participating player.
 */
export function createZeroAwards(playerIds: Iterable<string>): Map<string, number> {
  const awards = new Map<string, number>();
  for (const id of playerIds) {
    awards.set(id, 0);
  }
  return awards;
}

/**
 * Adds `points` to every recipient in `awards` (creating entries if absent).
 */
export function grantPoints(
  awards: Map<string, number>,
  recipientIds: Iterable<string>,
  points: number,
): Map<string, number> {
  if (points === 0) {
    return awards;
  }
  for (const id of recipientIds) {
    awards.set(id, (awards.get(id) ?? 0) + points);
  }
  return awards;
}

/**
 * Applies a map of point awards to a room's persistent scoreboard.
 */
export function applyScoreAwards(
  target: ScoreAwardTarget,
  awards: ReadonlyMap<string, number>,
): void {
  for (const [sessionId, points] of awards.entries()) {
    if (points !== 0) {
      target.awardPoints(sessionId, points);
    }
  }
}

/**
 * Returns players sorted by score descending, preserving input order on ties.
 */
export function sortByScoreDesc<T extends ScoredPlayer>(players: Iterable<T>): T[] {
  return Array.from(players).sort((a, b) => b.score - a.score);
}
