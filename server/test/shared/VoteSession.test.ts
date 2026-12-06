import { describe, expect, it } from "vitest";
import {
  VoteSession,
  haveAllConnectedVoted,
  tallyVotes,
} from "../../src/games/shared/VoteSession.js";

describe("VoteSession", () => {
  it("validates inactive session, invalid target, self-vote, and duplicate votes", () => {
    const session = new VoteSession({ allowSelfVote: false, maxRounds: 2 });
    expect(session.castVote("p1", "p2")).toEqual({ ok: false, error: "INACTIVE" });

    session.start(["p1", "p2", "p3"]);
    expect(session.castVote("p1", "p9")).toEqual({ ok: false, error: "INVALID_TARGET" });
    expect(session.castVote("p1", "p1")).toEqual({
      ok: false,
      error: "SELF_VOTE_FORBIDDEN",
    });

    expect(session.castVote("p1", "p2")).toEqual({ ok: true });
    expect(session.hasVoted("p1")).toBe(true);
    expect(session.castVote("p1", "p3")).toEqual({ ok: false, error: "ALREADY_VOTED" });
  });

  it("resolves a clear winner once all connected eligible voters have voted", () => {
    const session = new VoteSession();
    session.start(["p1", "p2", "p3"]);

    session.castVote("p1", "p2");
    session.castVote("p3", "p2");
    expect(session.tryResolve(["p1", "p2", "p3"])).toEqual({ status: "pending" });

    // If p2 disconnects before voting, connected voters (p1, p3) have all voted -> resolves!
    const resolution = session.tryResolve(["p1", "p3"]);
    expect(resolution.status).toBe("winner");
    if (resolution.status === "winner") {
      expect(resolution.winnerId).toBe("p2");
      expect(resolution.tally.counts.get("p2")).toBe(2);
      expect(resolution.tally.sortedCandidates[0]).toBe("p2");
    }
    expect(session.isActive).toBe(false);
  });

  it("triggers a revote among tied leaders on round 1 and returns no_winner on a second tie", () => {
    const session = new VoteSession({ allowSelfVote: false, maxRounds: 2 });
    session.start(["p1", "p2", "p3", "p4"]);

    session.castVote("p1", "p2");
    session.castVote("p3", "p2");
    session.castVote("p2", "p1");
    session.castVote("p4", "p1");

    const r1 = session.tryResolve(["p1", "p2", "p3", "p4"]);
    expect(r1.status).toBe("revote");
    if (r1.status === "revote") {
      expect(r1.nextRound).toBe(2);
      expect(r1.tiedIds).toEqual(["p1", "p2"]);
    }
    expect(session.isActive).toBe(true);
    expect(session.currentRound).toBe(2);
    expect(session.getCandidateIds()).toEqual(["p1", "p2"]);

    // Non-tied candidate rejected in revote
    expect(session.castVote("p4", "p3")).toEqual({ ok: false, error: "INVALID_TARGET" });

    // Second tie -> no_winner and session resets
    session.castVote("p1", "p2");
    session.castVote("p3", "p2");
    session.castVote("p2", "p1");
    session.castVote("p4", "p1");

    const r2 = session.tryResolve(["p1", "p2", "p3", "p4"]);
    expect(r2.status).toBe("no_winner");
    if (r2.status === "no_winner") {
      expect(r2.tiedIds).toEqual(["p1", "p2"]);
    }
    expect(session.isActive).toBe(false);
  });

  it("clears departed participant from candidates and invalidates votes cast for them", () => {
    const session = new VoteSession();
    session.start(["p1", "p2", "p3"]);
    session.castVote("p1", "p2");
    session.castVote("p2", "p3");

    const removedVoters = session.removeParticipant("p2");
    expect(removedVoters.sort()).toEqual(["p1", "p2"]);
    expect(session.getCandidateIds()).toEqual(["p1", "p3"]);
    expect(session.getVotedIds()).toEqual([]);
  });

  it("tallyVotes and haveAllConnectedVoted handle empty inputs safely", () => {
    expect(haveAllConnectedVoted([], new Map())).toBe(false);

    const emptyTally = tallyVotes(["p1", "p2"], new Map());
    expect(emptyTally.maxVotes).toBe(0);
    expect(emptyTally.leaders).toEqual([]);
    expect(emptyTally.isTie).toBe(false);
  });
});
