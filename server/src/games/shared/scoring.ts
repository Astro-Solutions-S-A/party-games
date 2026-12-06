export interface ScoreAwardTarget {
  awardPoints(sessionId: string, delta: number): void;
}

export interface ScoredPlayer {
  readonly sessionId: string;
  readonly name: string;
  readonly score: number;
}

export interface RankedStandingInput {
  readonly sessionId: string;
  readonly name?: string;
  readonly matchPoints: number;
  readonly totalPoints: number;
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

function compareStandingEntries(a: RankedStandingInput, b: RankedStandingInput): number {
  if (b.matchPoints !== a.matchPoints) {
    return b.matchPoints - a.matchPoints;
  }
  if (b.totalPoints !== a.totalPoints) {
    return b.totalPoints - a.totalPoints;
  }
  const nameCmp = (a.name ?? "").localeCompare(b.name ?? "", undefined, {
    sensitivity: "base",
  });
  if (nameCmp !== 0) {
    return nameCmp;
  }
  return a.sessionId.localeCompare(b.sessionId);
}

/**
 * Sorts match results by `matchPoints` descending (breaking display ties by
 * `totalPoints` descending, `name` ascending case-insensitively, then `sessionId`
 * ascending) and assigns competition ranks where equal `matchPoints` share the
 * same position (e.g. 1, 1, 3). Does not mutate the input array or its items.
 */
export function rankMatchStandings<T extends RankedStandingInput>(
  entries: readonly T[],
): Array<T & { rank: number }> {
  const sorted = [...entries].sort(compareStandingEntries);
  const ranked: Array<T & { rank: number }> = [];
  let prevRank = 0;

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i];
    const rank =
      i > 0 && entry.matchPoints === sorted[i - 1].matchPoints ? prevRank : i + 1;
    prevRank = rank;
    ranked.push({ ...entry, rank });
  }

  return ranked;
}
