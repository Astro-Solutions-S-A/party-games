import type { GameRoomContext } from "./types.js";

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleArray<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Strict majority (> 50%) for a given number of eligible connected players.
 * Returns 0 when eligibleCount <= 0.
 */
export function majorityThreshold(eligibleCount: number): number {
  if (eligibleCount <= 0) {
    return 0;
  }
  return Math.floor(eligibleCount / 2) + 1;
}

/**
 * Counts how many members of `eligibleIds` are present in `supporters`.
 */
export function countConnectedQuorum(
  eligibleConnectedIds: readonly string[],
  supporters: ReadonlySet<string>,
): { count: number; needed: number; reached: boolean } {
  const needed = majorityThreshold(eligibleConnectedIds.length);
  let count = 0;
  for (const id of eligibleConnectedIds) {
    if (supporters.has(id)) {
      count++;
    }
  }
  return {
    count,
    needed,
    reached: eligibleConnectedIds.length > 0 && count >= needed,
  };
}

/**
 * Reusable turn-order helper that skips disconnected or inactive players.
 */
export function pickNextActiveTurn(
  turnOrder: readonly string[],
  currentSessionId: string,
  isEligible: (sessionId: string) => boolean,
): string {
  if (turnOrder.length === 0) {
    return "";
  }
  const startIndex = turnOrder.indexOf(currentSessionId);
  const offsetStart = startIndex === -1 ? 0 : (startIndex + 1) % turnOrder.length;

  for (let i = 0; i < turnOrder.length; i++) {
    const candidate = turnOrder[(offsetStart + i) % turnOrder.length];
    if (isEligible(candidate)) {
      return candidate;
    }
  }

  return "";
}

export interface VoteTallyResult {
  counts: Map<string, number>;
  leaders: string[];
  maxVotes: number;
  isTie: boolean;
}

/**
 * Tallies votes against an explicit candidate list, returning vote counts and leader(s).
 */
export function tallyVotes(
  candidates: readonly string[],
  votesByVoter: ReadonlyMap<string, string>,
): VoteTallyResult {
  const candidateSet = new Set(candidates);
  const counts = new Map<string, number>();
  for (const candidate of candidates) {
    counts.set(candidate, 0);
  }

  for (const target of votesByVoter.values()) {
    if (candidateSet.has(target)) {
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }
  }

  let maxVotes = 0;
  for (const count of counts.values()) {
    if (count > maxVotes) {
      maxVotes = count;
    }
  }

  const leaders: string[] = [];
  if (maxVotes > 0) {
    for (const candidate of candidates) {
      if ((counts.get(candidate) ?? 0) === maxVotes) {
        leaders.push(candidate);
      }
    }
  }

  return {
    counts,
    leaders,
    maxVotes,
    isTie: leaders.length > 1,
  };
}

/**
 * Checks whether every currently connected eligible voter has cast a vote.
 */
export function haveAllConnectedVoted(
  eligibleConnectedVoters: readonly string[],
  votesByVoter: ReadonlyMap<string, string>,
): boolean {
  if (eligibleConnectedVoters.length === 0) {
    return false;
  }
  return eligibleConnectedVoters.every((voterId) => votesByVoter.has(voterId));
}

/**
 * Normalizes Spanish text for forgiving comparisons (case, accents, extra spaces).
 */
export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Applies a map of point awards to the room's persistent scoreboard.
 */
export function applyScoreAwards(
  ctx: GameRoomContext,
  awards: ReadonlyMap<string, number>,
): void {
  for (const [sessionId, points] of awards.entries()) {
    if (points !== 0) {
      ctx.awardPoints(sessionId, points);
    }
  }
}
