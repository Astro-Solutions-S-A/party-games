import { afterEach, describe, expect, it, vi } from "vitest";
import type { FakeClient } from "./helpers.js";
import {
  type NumeroFixture,
  currentClient,
  finishTurnByQuorum,
  lastError,
  numeroState,
  setupNumeroLobby,
  setupNumeroPlay,
} from "./numeroHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

const RESULT_WINDOW = 8_000;

function guessRight(f: NumeroFixture, client: FakeClient): void {
  f.harness.action(client, "guess", { number: f.numbers.get(client.sessionId) });
  vi.advanceTimersByTime(RESULT_WINDOW);
}

function guessWrong(f: NumeroFixture, client: FakeClient): void {
  f.harness.action(client, "guess", { number: f.numbers.get(client.sessionId)! + 1 });
  vi.advanceTimersByTime(RESULT_WINDOW);
}

function entry(f: NumeroFixture, client: FakeClient) {
  return numeroState(f).results.find((e) => e.sessionId === client.sessionId)!;
}

describe("config: Última oportunidad", () => {
  it("defaults to on, accepts booleans and rejects other values", async () => {
    const { harness, clients } = await setupNumeroLobby(3);
    const config = harness.room.state.numero.config;
    expect(config.lastChance).toBe(true);
    harness.action(clients[0], "update_config", { lastChance: false });
    expect(config.lastChance).toBe(false);
    harness.action(clients[0], "update_config", { lastChance: "si" });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_CONFIG");
    expect(config.lastChance).toBe(false);
    harness.action(clients[1], "update_config", { lastChance: true });
    expect(lastError(harness, clients[1])?.code).toBe("HOST_ONLY");
    expect(config.lastChance).toBe(false);
  });
});

describe("last chance trigger", () => {
  it("only starts when exactly one participant has not guessed", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    expect(state.lastChanceTurn).toBe(false);
    const first = currentClient(f);
    guessRight(f, first);
    expect(state.retiredIds.length).toBe(1);
    expect(state.lastChanceTurn).toBe(false);
    const second = currentClient(f);
    guessRight(f, second);
    expect(state.retiredIds.length).toBe(2);
    expect(state.lastChanceTurn).toBe(true);
    expect([first, second]).not.toContain(currentClient(f));
  });

  it("does not count disconnected participants as remaining", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    const first = currentClient(f);
    const away = f.clients.find((c) => c !== first)!;
    f.harness.drop(away);
    f.harness.action(first, "guess", { number: f.numbers.get(first.sessionId) });
    expect(state.currentTurnSessionId).not.toBe(away.sessionId);
    expect(state.lastChanceTurn).toBe(true);
  });

  it("ends the match after the final turn on a correct guess", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const last = currentClient(f);
    f.harness.action(last, "guess", { number: f.numbers.get(last.sessionId) });
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("last_chance");
    expect(state.lastChanceTurn).toBe(false);
    expect(entry(f, last).guessed).toBe(true);
  });

  it("ends the match after the final turn on a miss", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const last = currentClient(f);
    f.harness.action(last, "guess", { number: f.numbers.get(last.sessionId)! + 1 });
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("last_chance");
    expect(entry(f, last).guessed).toBe(false);
    expect(entry(f, last).penaltyPoints).toBe(5);
  });

  it("ends the match when the final turn times out", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 10 });
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    expect(state.lastChanceTurn).toBe(true);
    vi.advanceTimersByTime(10_001);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("last_chance");
  });

  it("ends the match when the final turn is passed with 'Siguiente'", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    expect(state.lastChanceTurn).toBe(true);
    finishTurnByQuorum(f);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("last_chance");
    expect(state.lastChanceTurn).toBe(false);
  });

  it("fewer than 2 participants during the final turn ends with not_enough_players", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const holder = currentClient(f);
    const [gone1, gone2] = f.clients.filter((c) => c !== holder);
    f.harness.leaveConsented(gone1);
    expect(state.subPhase).toBe("playing");
    expect(state.lastChanceTurn).toBe(true);
    f.harness.leaveConsented(gone2);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("not_enough_players");
  });

  it("the final-turn holder leaving when everyone else guessed ends the match", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    f.harness.leaveConsented(currentClient(f));
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("all_guessed");
  });

  it("keeps the old behavior when the option is off", async () => {
    const f = await setupNumeroPlay(3, { lastChance: false, maxRounds: 3 });
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    expect(state.lastChanceTurn).toBe(false);
    const last = currentClient(f);
    guessWrong(f, last);
    expect(state.subPhase).toBe("playing");
    expect(state.currentTurnSessionId).toBe(last.sessionId);
    expect(state.currentRound).toBe(2);
    guessWrong(f, last);
    guessWrong(f, last);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("max_rounds");
  });
});

describe("last chance with disconnects", () => {
  it("the final-turn holder returning within the grace keeps the turn", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const last = currentClient(f);
    f.harness.drop(last);
    vi.advanceTimersByTime(10_000);
    f.harness.reconnect(last);
    expect(state.currentTurnSessionId).toBe(last.sessionId);
    expect(state.lastChanceTurn).toBe(true);
    expect(state.subPhase).toBe("playing");
  });

  it("a grace that expires does not consume the final turn; it waits and is granted on return", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const last = currentClient(f);
    f.harness.drop(last);
    vi.advanceTimersByTime(15_001);
    expect(state.subPhase).toBe("playing");
    expect(state.currentTurnSessionId).toBe("");
    expect(state.lastChanceTurn).toBe(false);
    f.harness.reconnect(last);
    expect(state.currentTurnSessionId).toBe(last.sessionId);
    expect(state.lastChanceTurn).toBe(true);
    expect(state.subPhase).toBe("playing");
  });
});

describe("turns-used bonus", () => {
  it("adds 2 points per unused round on a first-round guess", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 5, pointsCorrect: 10 });
    const first = currentClient(f);
    guessRight(f, first);
    expect(f.harness.room.state.players.get(first.sessionId)!.score).toBe(18);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    expect(entry(f, first)).toMatchObject({ basePoints: 10, bonusPoints: 8, penaltyPoints: 0, roundGuessed: 1, matchPoints: 18 });
  });

  it("gives no bonus on the last round and keeps the wrong-guess penalty", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 3, lastChance: false });
    const state = numeroState(f);
    const a = currentClient(f);
    for (let i = 0; i < 6; i += 1) guessWrong(f, currentClient(f));
    expect(state.currentRound).toBe(3);
    guessRight(f, a);
    expect(f.harness.room.state.players.get(a.sessionId)!.score).toBe(-10 + 10);
    const b2 = currentClient(f);
    guessWrong(f, b2);
    guessWrong(f, currentClient(f));
    expect(state.subPhase).toBe("results");
    expect(entry(f, a)).toMatchObject({ basePoints: 10, bonusPoints: 0, penaltyPoints: 10, roundGuessed: 3, matchPoints: 0 });
  });

  it("players who guess in the same round with the same attempts tie", async () => {
    const f = await setupNumeroPlay(3);
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    guessRight(f, currentClient(f));
    const state = numeroState(f);
    expect(state.subPhase).toBe("results");
    expect(state.results.map((e) => e.rank)).toEqual([1, 1, 1]);
    expect(state.results.every((e) => e.matchPoints === 18)).toBe(true);
  });

  it("ranks an earlier round above a later one and a first attempt above a retry", async () => {
    const f = await setupNumeroPlay(3, { lastChance: false });
    const first = currentClient(f);
    guessWrong(f, first);
    const p2 = currentClient(f);
    guessRight(f, p2);
    const p3 = currentClient(f);
    guessRight(f, p3);
    guessRight(f, first);
    const state = numeroState(f);
    expect(state.subPhase).toBe("results");
    expect(entry(f, p2).rank).toBe(1);
    expect(entry(f, p3).rank).toBe(1);
    expect(entry(f, first).rank).toBe(3);
    expect(entry(f, first)).toMatchObject({ basePoints: 10, bonusPoints: 6, penaltyPoints: 5, roundGuessed: 2 });
  });
});
