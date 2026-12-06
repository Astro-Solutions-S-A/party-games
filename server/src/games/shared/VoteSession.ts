export interface VoteTallyResult {
  counts: Map<string, number>;
  leaders: string[];
  maxVotes: number;
  isTie: boolean;
  sortedCandidates: string[];
}

export type CastVoteError =
  | "INACTIVE"
  | "ALREADY_VOTED"
  | "INVALID_TARGET"
  | "SELF_VOTE_FORBIDDEN";

export type CastVoteResult =
  | { ok: true }
  | { ok: false; error: CastVoteError };

export type VoteResolution =
  | { status: "pending" }
  | { status: "winner"; winnerId: string; tally: VoteTallyResult }
  | { status: "revote"; tiedIds: string[]; nextRound: number; tally: VoteTallyResult }
  | { status: "no_winner"; tiedIds: string[]; tally: VoteTallyResult };

export interface VoteSessionOptions {
  allowSelfVote?: boolean;
  maxRounds?: number;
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

  const leaders =
    maxVotes > 0
      ? candidates.filter((candidate) => (counts.get(candidate) ?? 0) === maxVotes)
      : [];

  const sortedCandidates = [...candidates].sort(
    (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0),
  );

  return {
    counts,
    leaders,
    maxVotes,
    isTie: leaders.length > 1,
    sortedCandidates,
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
 * Game-agnostic voting session supporting single-vote validation, optional no-self-vote,
 * connected-only completion, tie revotes among tied leaders, and multi-round tie termination.
 */
export class VoteSession {
  private active = false;
  private round = 0;
  private candidates: string[] = [];
  private readonly votes = new Map<string, string>();
  private readonly allowSelfVote: boolean;
  private readonly maxRounds: number;

  constructor(options: VoteSessionOptions = {}) {
    this.allowSelfVote = options.allowSelfVote ?? false;
    this.maxRounds = Math.max(1, options.maxRounds ?? 2);
  }

  get isActive(): boolean {
    return this.active;
  }

  get currentRound(): number {
    return this.round;
  }

  getCandidateIds(): readonly string[] {
    return this.candidates;
  }

  getVotedIds(): string[] {
    return Array.from(this.votes.keys());
  }

  hasVoted(voterId: string): boolean {
    return this.votes.has(voterId);
  }

  start(candidateIds: readonly string[], round: number = 1): void {
    this.votes.clear();
    this.candidates = [...candidateIds];
    this.round = round;
    this.active = true;
  }

  reset(): void {
    this.votes.clear();
    this.candidates = [];
    this.round = 0;
    this.active = false;
  }

  castVote(voterId: string, targetId: string): CastVoteResult {
    if (!this.active) {
      return { ok: false, error: "INACTIVE" };
    }
    if (this.votes.has(voterId)) {
      return { ok: false, error: "ALREADY_VOTED" };
    }
    if (!this.candidates.includes(targetId)) {
      return { ok: false, error: "INVALID_TARGET" };
    }
    if (!this.allowSelfVote && targetId === voterId) {
      return { ok: false, error: "SELF_VOTE_FORBIDDEN" };
    }

    this.votes.set(voterId, targetId);
    return { ok: true };
  }

  removeParticipant(participantId: string): string[] {
    const candidateIdx = this.candidates.indexOf(participantId);
    if (candidateIdx !== -1) {
      this.candidates.splice(candidateIdx, 1);
    }

    const removedVoters: string[] = [];
    if (this.votes.delete(participantId)) {
      removedVoters.push(participantId);
    }

    for (const [voterId, targetId] of this.votes.entries()) {
      if (targetId === participantId) {
        this.votes.delete(voterId);
        removedVoters.push(voterId);
      }
    }

    return removedVoters;
  }

  getEligibleVoters(connectedActiveIds: readonly string[]): string[] {
    if (this.candidates.length === 0) {
      return [];
    }
    if (this.allowSelfVote) {
      return [...connectedActiveIds];
    }
    return connectedActiveIds.filter((voterId) =>
      this.candidates.some((candidateId) => candidateId !== voterId),
    );
  }

  tryResolve(connectedActiveIds: readonly string[]): VoteResolution {
    if (!this.active) {
      return { status: "pending" };
    }

    const eligibleVoters = this.getEligibleVoters(connectedActiveIds);
    if (!haveAllConnectedVoted(eligibleVoters, this.votes)) {
      return { status: "pending" };
    }

    const tally = tallyVotes(this.candidates, this.votes);
    if (tally.isTie) {
      if (this.round < this.maxRounds) {
        const nextRound = this.round + 1;
        this.start(tally.leaders, nextRound);
        return { status: "revote", tiedIds: tally.leaders, nextRound, tally };
      }
      this.reset();
      return { status: "no_winner", tiedIds: tally.leaders, tally };
    }

    if (tally.leaders.length === 0) {
      this.reset();
      return { status: "no_winner", tiedIds: [], tally };
    }

    const winnerId = tally.leaders[0];
    this.reset();
    return { status: "winner", winnerId, tally };
  }
}
