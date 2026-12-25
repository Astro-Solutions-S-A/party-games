import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rank } from "../src/games/veintiuno/deck.js";
import {
  errorCode,
  finishResolution,
  handOf,
  privateOf,
  scoreOf,
  setupConfig,
  setupMatch,
  standAll,
  stateOf,
  voteAll,
} from "./veintiunoHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("21 Mentiroso setup and drawing", () => {
  it("has ADR-023 defaults and validates host-only atomic config", async () => {
    const f = await setupConfig(3);
    const [host, guest] = f.clients;
    const config = stateOf(f).config;
    expect(config.toJSON()).toEqual({ rounds: 3, drawSeconds: 30, voteSeconds: 15 });

    f.harness.action(guest, "update_config", { rounds: 1 });
    expect(errorCode(f, guest)).toBe("HOST_ONLY");

    for (const bad of [
      { rounds: 0 },
      { rounds: 6 },
      { drawSeconds: 14 },
      { drawSeconds: 61 },
      { voteSeconds: 9 },
      { voteSeconds: 31 },
      { rounds: 1.5 },
      { rounds: 2, voteSeconds: "20" },
    ]) {
      f.harness.action(host, "update_config", bad);
      expect(errorCode(f, host)).toBe("INVALID_CONFIG");
    }
    expect(config.toJSON()).toEqual({ rounds: 3, drawSeconds: 30, voteSeconds: 15 });

    f.harness.action(host, "update_config", { rounds: 5, drawSeconds: 15, voteSeconds: 30 });
    expect(config.toJSON()).toEqual({ rounds: 5, drawSeconds: 15, voteSeconds: 30 });
    f.harness.action(guest, "start_round");
    expect(errorCode(f, guest)).toBe("HOST_ONLY");
    f.harness.dispose();
  });

  it("deals one hidden and one visible card and keeps the soft total private", async () => {
    const f = await setupMatch(3, [["6", "A", "2", "3", "4", "5"]]);
    const [p1] = f.clients;
    expect(stateOf(f).subPhase).toBe("drawing");
    expect(f.harness.room.state.phase).toBe("round");
    expect(stateOf(f).turnDeadline).toBe(31_000);
    expect(handOf(f, p1).cards.map((c) => c.rank)).toEqual(["A"]);
    expect(handOf(f, p1).visibleSum).toBe(1);
    expect(privateOf(f, p1)).toMatchObject({
      hiddenCard: { rank: "6" },
      total: 17,
      isOver: false,
      spectator: false,
      myVote: null,
    });
    f.harness.dispose();
  });

  it("rejects drawing after going over or standing, telling only the sender", async () => {
    const f = await setupMatch(3, [["K", "Q", "5", "6", "2", "3", "5", "9"]]);
    const [p1, p2] = f.clients;
    f.harness.action(p1, "draw_card");
    expect(privateOf(f, p1)).toMatchObject({ total: 25, isOver: true });
    expect(handOf(f, p1).stood).toBe(false);

    const before = JSON.stringify(stateOf(f).toJSON());
    const othersBefore = p2.sentMessages.length;
    f.harness.action(p1, "draw_card");
    expect(errorCode(f, p1)).toBe("OVER_LIMIT");
    expect(JSON.stringify(stateOf(f).toJSON())).toBe(before);
    expect(p2.sentMessages).toHaveLength(othersBefore);

    f.harness.action(p2, "stand");
    f.harness.action(p2, "draw_card");
    expect(errorCode(f, p2)).toBe("ALREADY_STOOD");
    f.harness.action(p2, "stand");
    expect(errorCode(f, p2)).toBe("ALREADY_STOOD");
    f.harness.dispose();
  });

  it("does not auto-stand on 21, ends early once all stood, and stands laggards on timeout", async () => {
    const f = await setupMatch(3, [["K", "A"]]);
    expect(privateOf(f, f.clients[0]).total).toBe(21);
    expect(handOf(f, f.clients[0]).stood).toBe(false);
    standAll(f, f.clients.slice(0, 2));
    expect(stateOf(f).subPhase).toBe("drawing");
    standAll(f, f.clients.slice(2));
    expect(stateOf(f).subPhase).toBe("reveal");
    f.harness.dispose();

    const late = await setupMatch(3, [], { drawSeconds: 15 });
    vi.advanceTimersByTime(14_999);
    expect(stateOf(late).subPhase).toBe("drawing");
    vi.advanceTimersByTime(1);
    expect(stateOf(late).subPhase).not.toBe("drawing");
    expect(Array.from(stateOf(late).hands).every((hand) => hand.stood)).toBe(true);
    late.harness.dispose();
  });
});

describe("21 Mentiroso voting, reveal and scoring", () => {
  it("accepts one secret vote per other participant, including players who went over", async () => {
    // p1 judged (visible 10, hidden 9 = 19); p2 is over after drawing.
    const f = await setupMatch(4, [["9", "K", "K", "Q", "2", "3", "4", "5", "5"]]);
    const [p1, p2, p3, p4] = f.clients;
    f.harness.action(p1, "cast_vote", { vote: "over" });
    expect(errorCode(f, p1)).toBe("INVALID_PHASE");
    f.harness.action(p2, "draw_card");
    f.harness.action(p1, "draw_card");
    standAll(f);

    const state = stateOf(f);
    expect(state.subPhase).toBe("voting");
    expect(f.harness.room.state.phase).toBe("vote");
    expect(state.judgedSessionId).toBe("p1");
    expect([state.resolutionIndex, state.resolutionTotal]).toEqual([1, 4]);
    expect([state.votesCast, state.eligibleVoterCount]).toEqual([0, 3]);
    f.harness.action(p1, "cast_vote", { vote: "over" });
    expect(errorCode(f, p1)).toBe("CANNOT_VOTE_SELF");
    f.harness.action(p3, "cast_vote", { vote: "maybe" });
    expect(errorCode(f, p3)).toBe("INVALID_VOTE");
    expect(privateOf(f, p2).isOver).toBe(true);
    f.harness.action(p2, "cast_vote", { vote: "over" });
    expect(privateOf(f, p2).myVote).toBe("over");
    f.harness.action(p2, "cast_vote", { vote: "not_over" });
    expect(errorCode(f, p2)).toBe("ALREADY_VOTED");
    expect(state.votesCast).toBe(1);
    expect(state.lastReveal.sessionId).toBe("");
    voteAll(f, "over", [p3, p4]);
    expect(state.subPhase).toBe("reveal");
    f.harness.dispose();
  });

  it.each([
    { name: "uncaught over", hidden: "K", votes: ["not_over", "not_over"], hand: 10, saidOver: false },
    { name: "caught over", hidden: "K", votes: ["over", "over"], hand: -5, saidOver: true },
    { name: "tie on an over hand", hidden: "K", votes: ["over", "not_over"], hand: 10, saidOver: false },
    { name: "no votes", hidden: "K", votes: [], hand: 10, saidOver: false },
    { name: "fooled table", hidden: "5", votes: ["over", "over"], hand: 15, saidOver: true },
    { name: "believed", hidden: "5", votes: ["not_over", "not_over"], hand: 10, saidOver: false },
  ])("scores a voted hand: $name", async ({ hidden, votes, hand, saidOver }) => {
    // p1 shows 4 + K = 14; hidden K makes 24, hidden 5 makes 19.
    const ranks: Rank[] = [hidden as Rank, "4", "2", "3", "2", "3", "K"];
    const f = await setupMatch(3, [[...ranks]]);
    const [p1, ...voters] = f.clients;
    f.harness.action(p1, "draw_card");
    standAll(f);
    votes.forEach((vote, i) => f.harness.action(voters[i], "cast_vote", { vote }));
    if (votes.length < 2) {
      vi.advanceTimersByTime(15_000);
    }

    const reveal = stateOf(f).lastReveal;
    const isOver = hidden === "K";
    expect(reveal.toJSON()).toMatchObject({
      sessionId: "p1",
      name: "Jugador1",
      kind: "voted",
      hiddenRank: hidden,
      total: isOver ? 24 : 19,
      isOver,
      tableSaidOver: saidOver,
      handPoints: hand,
    });
    expect(scoreOf(f, p1)).toBe(hand);
    votes.forEach((vote, i) => {
      const correct = (vote === "over") === isOver;
      expect(reveal.votes[i].correct).toBe(correct);
      expect(scoreOf(f, voters[i])).toBe(correct ? 2 : 0);
    });
    expect(handOf(f, p1).resolved).toBe(true);
    expect(handOf(f, p1).cards.map((c) => c.rank)).toEqual(["4", "K"]);
    f.harness.dispose();
  });

  it("skips the vote for visible 11 and 21+, and votes on visible 12 and 20", async () => {
    // visible: p1 = 11, p2 = 12, p3 = 20, p4 = 21
    const f = await setupMatch(4, [["9", "5", "9", "7", "A", "K", "2", "J", "6", "5", "Q", "K", "A"]]);
    const [p1, p2, p3, p4] = f.clients;
    f.harness.action(p1, "draw_card"); // 5 + 6 = 11
    f.harness.action(p2, "draw_card"); // 7 + 5 = 12
    f.harness.action(p3, "draw_card"); // K + Q = 20
    f.harness.action(p4, "draw_card"); // J + K = 20
    f.harness.action(p4, "draw_card"); // not allowed: already over
    standAll(f);
    expect(errorCode(f, p4)).toBe("OVER_LIMIT");
    const state = stateOf(f);
    const sums = Array.from(state.hands).map((h) => h.visibleSum);
    expect(sums).toEqual([11, 12, 20, 20]);
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.toJSON()).toMatchObject({ kind: "safe", total: 20, handPoints: 15 });
    expect(state.lastReveal.votes).toHaveLength(0);
    expect(state.turnStartsAt).toBe(Date.now() + 8_000);
    for (const client of [p2, p3]) {
      vi.advanceTimersByTime(8_000);
      expect(state.subPhase).toBe("voting");
      expect(state.judgedSessionId).toBe(client.sessionId);
      vi.advanceTimersByTime(15_000);
    }
    f.harness.dispose();

    const over = await setupMatch(3, [["2", "K", "2", "3", "2", "3", "A", "Q"]]);
    over.harness.action(over.clients[0], "draw_card"); // visible K + A = 11
    over.harness.action(over.clients[0], "draw_card"); // visible 21
    standAll(over);
    expect(stateOf(over).subPhase).toBe("reveal");
    expect(stateOf(over).lastReveal.toJSON()).toMatchObject({
      kind: "public_over",
      isOver: true,
      total: 23,
      handPoints: 0,
      votes: [],
    });
    over.harness.dispose();
  });

  it("rotates the opening player every round", async () => {
    const f = await setupMatch(3, [], { rounds: 4 });
    const openers: string[] = [];
    for (let round = 1; round <= 4; round++) {
      standAll(f);
      openers.push(stateOf(f).judgedSessionId);
      finishResolution(f);
    }
    expect(openers).toEqual(["p1", "p2", "p3", "p1"]);
    expect(stateOf(f).subPhase).toBe("results");
    f.harness.dispose();
  });

  it("ranks the match, accumulates room scores across matches and leaves no timers", async () => {
    const f = await setupMatch(3, [["K", "A"]], { rounds: 1 });
    const [p1, p2] = f.clients;
    standAll(f);
    finishResolution(f);
    const state = stateOf(f);
    expect(state.result.reason).toBe("rounds_completed");
    expect(state.result.entries[0].toJSON()).toEqual({
      sessionId: "p1",
      name: "Jugador1",
      totalPoints: scoreOf(f, p1),
      matchPoints: scoreOf(f, p1),
      rank: 1,
    });
    expect(f.harness.room.state.phase).toBe("results");
    expect(privateOf(f, p1)).toMatchObject({ hiddenCard: null, total: null });
    expect(vi.getTimerCount()).toBe(0);

    const firstScore = scoreOf(f, p2);
    f.harness.send(p1, "new_round");
    expect(stateOf(f).subPhase).toBe("drawing");
    expect(f.harness.room.state.roundNumber).toBe(2);
    expect(scoreOf(f, p2)).toBe(firstScore);
    standAll(f);
    finishResolution(f);
    for (const entry of stateOf(f).result.entries) {
      const score = f.harness.room.state.players.get(entry.sessionId)!.score;
      expect(entry.totalPoints).toBe(score);
    }
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });

  it("clears timers on return to lobby and on dispose", async () => {
    const f = await setupMatch(3);
    f.harness.send(f.clients[0], "return_to_lobby");
    expect(stateOf(f).subPhase).toBe("idle");
    expect(stateOf(f).hands).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();

    const other = await setupMatch(3);
    standAll(other);
    other.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });
});
