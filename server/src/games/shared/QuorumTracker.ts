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

export interface QuorumStatus {
  count: number;
  needed: number;
  reached: boolean;
  activeSupporters: string[];
}

/**
 * Evaluates how many members of `eligibleConnectedIds` currently support the proposal.
 */
export function countConnectedQuorum(
  eligibleConnectedIds: readonly string[],
  supporters: ReadonlySet<string>,
): QuorumStatus {
  const needed = majorityThreshold(eligibleConnectedIds.length);
  const activeSupporters: string[] = [];

  for (const id of eligibleConnectedIds) {
    if (supporters.has(id)) {
      activeSupporters.push(id);
    }
  }

  return {
    count: activeSupporters.length,
    needed,
    reached: eligibleConnectedIds.length > 0 && activeSupporters.length >= needed,
    activeSupporters,
  };
}

/**
 * Game-agnostic quorum tracker counting only currently eligible connected players.
 */
export class QuorumTracker {
  private readonly supporters = new Set<string>();

  has(playerId: string): boolean {
    return this.supporters.has(playerId);
  }

  set(playerId: string, support: boolean): boolean {
    if (support) {
      this.supporters.add(playerId);
      return true;
    }
    this.supporters.delete(playerId);
    return false;
  }

  toggle(playerId: string): boolean {
    return this.set(playerId, !this.supporters.has(playerId));
  }

  remove(playerId: string): void {
    this.supporters.delete(playerId);
  }

  clear(): void {
    this.supporters.clear();
  }

  evaluate(eligibleConnectedIds: readonly string[]): QuorumStatus {
    return countConnectedQuorum(eligibleConnectedIds, this.supporters);
  }
}
