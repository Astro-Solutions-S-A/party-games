import { afterEach, describe, expect, it, vi } from "vitest";
import {
  errorCode,
  finishResolution,
  handOf,
  privateOf,
  setupMatch,
  standAll,
  stateOf,
  voteAll,
} from "./veintiunoHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

/** Every seat shows 4 + K = 14 after one draw, so every hand goes to a vote. */
const VOTED_HANDS = ["2", "K", "3", "K", "5", "K", "6", "K"] as const;

describe("21 Mentiroso disconnections and spectators", () => {
  it("restores the hidden card and phase on reconnect", async () => {
    const f = await setupMatch(3, [["6", "A"]]);
    const [p1] = f.clients;
    f.harness.drop(p1);
    vi.advanceTimersByTime(5_000);
    f.harness.reconnect(p1);
    expect(privateOf(f, p1)).toMatchObject({
      subPhase: "drawing",
      hiddenCard: { rank: "6" },
      total: 17,
    });
    f.harness.dispose();
  });

  it("excludes dropped players from 'all stood' but still resolves their hand", async () => {
    const f = await setupMatch(3);
    const [p1, p2, p3] = f.clients;
    standAll(f, [p2, p3]);
    f.harness.drop(p1);
    expect(stateOf(f).subPhase).not.toBe("drawing");
    expect(stateOf(f).resolutionTotal).toBe(3);
    expect(handOf(f, p1).stood).toBe(true);
    f.harness.dispose();
  });

  it("keeps a dropped player's hand until the time limit, then stands and resolves it", async () => {
    const f = await setupMatch(3, [["K", "A"]]);
    const [p1, p2] = f.clients;
    f.harness.drop(p1);
    f.harness.action(p2, "stand");
    vi.advanceTimersByTime(29_999);
    expect(handOf(f, p1).stood).toBe(false);
    vi.advanceTimersByTime(1);
    expect(handOf(f, p1).stood).toBe(true);
    expect(stateOf(f).lastReveal.toJSON()).toMatchObject({ sessionId: "p1", handPoints: 20 });
    f.harness.dispose();
  });

  it("closes the vote when the last pending voter leaves", async () => {
    const f = await setupMatch(4, [["2", "K", "3", "K", "5", "K", "6", "K", "4", "4", "4", "4"]]);
    const [, p2, p3, p4] = f.clients;
    f.clients.forEach((c) => f.harness.action(c, "draw_card"));
    standAll(f);
    voteAll(f, "over", [p2, p3]);
    expect(stateOf(f).subPhase).toBe("voting");
    f.harness.leaveConsented(p4);
    expect(stateOf(f).subPhase).toBe("reveal");
    f.harness.dispose();
  });

  it("lets the clock end both phases when nobody is connected", async () => {
    const f = await setupMatch(3, [[...VOTED_HANDS]]);
    f.clients.forEach((c) => f.harness.action(c, "draw_card"));
    f.clients.forEach((c) => f.harness.drop(c));
    expect(stateOf(f).subPhase).toBe("drawing");
    vi.advanceTimersByTime(30_000);
    expect(stateOf(f).subPhase).toBe("voting");
    vi.advanceTimersByTime(14_999);
    expect(stateOf(f).subPhase).toBe("voting");
    vi.advanceTimersByTime(1);
    expect(stateOf(f).subPhase).toBe("reveal");
    f.harness.dispose();
  });

  it("keeps a cast vote after its voter drops and closes on the connected voters", async () => {
    const f = await setupMatch(4, [["2", "K", "3", "K", "5", "K", "6", "K", "4", "4", "4", "4"]]);
    const [, p2, p3, p4] = f.clients;
    f.clients.forEach((c) => f.harness.action(c, "draw_card"));
    standAll(f);
    const state = stateOf(f);
    f.harness.action(p2, "cast_vote", { vote: "over" });
    f.harness.drop(p2);
    expect([state.votesCast, state.eligibleVoterCount]).toEqual([1, 3]);
    f.harness.drop(p3);
    expect([state.votesCast, state.eligibleVoterCount]).toEqual([1, 2]);
    f.harness.reconnect(p3);
    expect([state.votesCast, state.eligibleVoterCount]).toEqual([1, 3]);
    f.harness.action(p3, "cast_vote", { vote: "over" });
    expect(state.subPhase).toBe("voting");
    f.harness.drop(p4);
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.votes.map((v) => v.sessionId)).toEqual(["p2", "p3"]);
    expect([state.votesCast, state.eligibleVoterCount]).toEqual([2, 2]);
    f.harness.dispose();
  });

  it("resolves the hand of an expired seat and never deals that player again", async () => {
    const f = await setupMatch(4, [], { rounds: 2, drawSeconds: 60 });
    const [p1, p2, p3, p4] = f.clients;
    (f.harness.room as any).reconnectionGraceSeconds = 10;
    f.harness.drop(p1);
    vi.advanceTimersByTime(10_000); // the seat expires while still drawing
    expect(stateOf(f).subPhase).toBe("drawing");
    expect(f.harness.room.state.players.has("p1")).toBe(false);
    standAll(f, [p2, p3, p4]);
    const state = stateOf(f);
    expect(Array.from(state.playerIds)).toEqual(["p2", "p3", "p4"]);
    expect(state.resolutionTotal).toBe(4);
    expect(handOf(f, p1).name).toBe("Jugador1");
    finishResolution(f);
    expect(state.currentRound).toBe(2);
    expect(Array.from(state.hands).map((h) => h.sessionId)).toEqual(["p2", "p3", "p4"]);
    standAll(f, [p2, p3, p4]);
    finishResolution(f);
    expect(state.result.entries.map((e) => e.sessionId).sort()).toEqual(["p2", "p3", "p4"]);
    f.harness.dispose();
  });

  it("keeps a leaver's hand mid-drawing and names them at the reveal", async () => {
    const f = await setupMatch(3, [["K", "A"]]);
    const [p1, p2, p3] = f.clients;
    f.harness.leaveConsented(p1);
    expect(stateOf(f).subPhase).toBe("drawing");
    standAll(f, [p2, p3]);
    expect(stateOf(f).lastReveal.toJSON()).toMatchObject({
      sessionId: "p1",
      name: "Jugador1",
      total: 21,
    });
    f.harness.dispose();
  });

  it("finishes with not_enough_players below two participants", async () => {
    const f = await setupMatch(3);
    const [p1, p2] = f.clients;
    standAll(f);
    f.harness.leaveConsented(p1);
    expect(stateOf(f).subPhase).not.toBe("results");
    f.harness.leaveConsented(p2);
    expect(stateOf(f).result.reason).toBe("not_enough_players");
    expect(stateOf(f).subPhase).toBe("results");
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });

  it("keeps mid-match joiners as spectators until the next match", async () => {
    const f = await setupMatch(3, [[...VOTED_HANDS]], { rounds: 1 });
    const late = f.harness.join("p9", "Tarde");
    expect(Array.from(stateOf(f).spectatorIds)).toEqual(["p9"]);
    expect(privateOf(f, late)).toMatchObject({ spectator: true, hiddenCard: null, total: null });
    f.harness.action(late, "draw_card");
    expect(errorCode(f, late)).toBe("SPECTATOR_CANNOT_PLAY");
    f.clients.forEach((c) => f.harness.action(c, "draw_card"));
    standAll(f);
    expect(stateOf(f).eligibleVoterCount).toBe(2);
    f.harness.action(late, "cast_vote", { vote: "over" });
    expect(errorCode(f, late)).toBe("SPECTATOR_CANNOT_PLAY");
    voteAll(f, "over", f.clients);
    finishResolution(f);
    f.harness.send(f.clients[0], "new_round");
    expect(Array.from(stateOf(f).playerIds)).toContain("p9");
    expect(Array.from(stateOf(f).spectatorIds)).toEqual([]);
    f.harness.dispose();
  });

  it("deals from two decks above 8 participants", async () => {
    // Five visible aces cannot come from a single deck.
    const ranks = Array.from({ length: 5 }, () => ["2", "A"] as const).flat();
    const f = await setupMatch(9, [ranks]);
    const visible = Array.from(stateOf(f).hands).map((h) => h.cards[0].rank);
    expect(visible.filter((rank) => rank === "A")).toHaveLength(5);
    f.harness.dispose();
  });
});
