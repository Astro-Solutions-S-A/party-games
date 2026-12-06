import { afterEach, describe, expect, it, vi } from "vitest";
import {
  currentClient,
  finishTurnByQuorum,
  lastError,
  numeroState,
  privateOf,
  setupNumeroLobby,
  setupNumeroPlay,
} from "./numeroHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("themes with step", () => {
  it("applies each theme's range and step and exposes the number of possible values", async () => {
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    const { config, possibleValues, themes } = harness.room.state.numero;
    expect([config.minNumber, config.maxNumber, config.step, possibleValues]).toEqual([1, 100, 1, 100]);
    harness.action(clients[0], "update_config", { themeId: "precio-colones" });
    expect([config.minNumber, config.maxNumber, config.step]).toEqual([500, 50000, 500]);
    expect(harness.room.state.numero.possibleValues).toBe(100);
    harness.action(clients[0], "update_config", { themeId: "nota" });
    expect([config.minNumber, config.maxNumber, config.step]).toEqual([1, 10, 1]);
    expect(harness.room.state.numero.possibleValues).toBe(10);
    expect(themes.find((t) => t.id === "precio-colones")!.suggestedStep).toBe(500);
    expect(themes.find((t) => t.id === "edad")!.fixedRange).toBe(true);
    expect(themes.find((t) => t.id === "personalizado")!.fixedRange).toBe(false);
  });

  it("locks range and step for built-in themes", async () => {
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    harness.action(clients[0], "update_config", { maxNumber: 200 });
    expect(lastError(harness, clients[0])?.code).toBe("RANGE_LOCKED");
    expect(harness.room.state.numero.config.maxNumber).toBe(100);
  });

  it("validates custom step >= 1 and (max-min) divisible by step", async () => {
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    const config = harness.room.state.numero.config;
    harness.action(clients[0], "update_config", { themeId: "personalizado", customLabel: "X" });
    harness.action(clients[0], "update_config", { minNumber: 0, maxNumber: 100, step: 0 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_CONFIG");
    harness.action(clients[0], "update_config", { minNumber: 0, maxNumber: 100, step: 30 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_STEP");
    harness.action(clients[0], "update_config", { minNumber: 0, maxNumber: 100, step: 25 });
    expect(config.step).toBe(25);
    expect(harness.room.state.numero.possibleValues).toBe(5);
  });

  it("rejects assigned numbers and guesses that are off-step (Precio and custom step)", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    harness.action(clients[0], "update_config", { themeId: "precio-colones" });
    harness.action(clients[0], "start_round");
    harness.action(clients[0], "submit_number", { number: 1250 });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_NOT_ON_STEP");
    harness.action(clients[0], "submit_number", { number: 50500 });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_OUT_OF_RANGE");
    clients.forEach((c) => harness.action(c, "submit_number", { number: 1500 }));
    expect(numeroState({ harness }).subPhase).toBe("playing");
    const turn = clients.find((c) => c.sessionId === numeroState({ harness }).currentTurnSessionId)!;
    harness.action(turn, "guess", { number: 1000 + 1 });
    expect(lastError(harness, turn)?.code).toBe("GUESS_NOT_ON_STEP");
    harness.action(turn, "guess", { number: 0 });
    expect(lastError(harness, turn)?.code).toBe("GUESS_OUT_OF_RANGE");
    harness.action(turn, "guess", { number: 1500 });
    expect(numeroState({ harness }).retiredIds).toContain(turn.sessionId);
  });

  it("accepts custom-step values only from min", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3, { minNumber: 3, maxNumber: 33, step: 10 });
    harness.action(clients[0], "start_round");
    harness.action(clients[0], "submit_number", { number: 10 });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_NOT_ON_STEP");
    harness.action(clients[0], "submit_number", { number: 13 });
    expect(numeroState({ harness }).submittedIds).toContain("p1");
  });
});

describe("turn grace on disconnect", () => {
  it("resumes the same turn with the remaining time when back within 15 s", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 60 });
    const state = numeroState(f);
    const holder = currentClient(f);
    const deadline = state.turnDeadline;
    const turnNumber = state.turnNumber;
    f.harness.drop(holder);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);
    vi.advanceTimersByTime(10_000);
    expect(state.currentTurnSessionId).toBe(holder.sessionId);
    f.harness.reconnect(holder);
    expect(state.graceDeadline).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(state.currentTurnSessionId).toBe(holder.sessionId);
    expect(state.turnDeadline).toBe(deadline);
    expect(state.turnNumber).toBe(turnNumber);
    expect(privateOf(f.harness, holder).isMyTurn).toBe(true);
  });

  it("passes the turn after 15 s without counting it as used", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 1 });
    const state = numeroState(f);
    const holder = currentClient(f);
    f.harness.drop(holder);
    vi.advanceTimersByTime(14_999);
    expect(state.currentTurnSessionId).toBe(holder.sessionId);
    vi.advanceTimersByTime(2);
    expect(state.currentTurnSessionId).not.toBe(holder.sessionId);
    expect(state.currentRound).toBe(1);
    f.harness.reconnect(holder);
    // The skipped player still gets their turn in this round: 3 turns total before max_rounds.
    let turns = 0;
    while (state.subPhase === "playing") {
      turns += 1;
      finishTurnByQuorum(f);
    }
    expect(turns).toBe(3);
  });

  it("a turn timer ending during the grace passes the turn unused", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 10, maxRounds: 1 });
    const state = numeroState(f);
    vi.advanceTimersByTime(5_000);
    const holder = currentClient(f);
    f.harness.drop(holder);
    expect(state.graceDeadline).toBe(state.turnDeadline);
    vi.advanceTimersByTime(5_001);
    expect(state.currentTurnSessionId).not.toBe(holder.sessionId);
    f.harness.reconnect(holder);
    let turns = 1;
    while (state.subPhase === "playing") {
      finishTurnByQuorum(f);
      if (state.subPhase === "playing") turns += 1;
    }
    expect(turns).toBe(3);
  });
});

describe("editing assigned numbers", () => {
  it("lets the assigner edit until the phase closes; latest wins; readiness unchanged", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3);
    harness.action(clients[0], "start_round");
    const state = numeroState({ harness });
    harness.action(clients[0], "submit_number", { number: 2_000_000 });
    harness.action(clients[0], "submit_number", { number: 3_000_000 });
    expect(state.submittedIds.length).toBe(1);
    expect(privateOf(harness, clients[0]).submittedNumber).toBe(3_000_000);
    const target = privateOf(harness, clients[0]).targetSessionId as string;
    harness.action(clients[1], "submit_number", { number: 4_000_000 });
    harness.action(clients[2], "submit_number", { number: 4_000_000 });
    expect(state.subPhase).toBe("playing");
    const owner = clients.find((c) => c.sessionId === target)!;
    const other = clients.find((c) => c !== owner)!;
    expect(privateOf(harness, other).numbers.find((n: any) => n.sessionId === target).number).toBe(3_000_000);
    harness.action(clients[0], "submit_number", { number: 5_000_000 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_PHASE");
  });
});

describe("spectators (late joiners)", () => {
  it("allows joining during play as a spectator: sees numbers, no own number, not in derangement or quorum", async () => {
    const f = await setupNumeroPlay(4);
    const state = numeroState(f);
    const spec = f.harness.join("s1", "Espectador");
    expect(state.playerIds).not.toContain("s1");
    const priv = privateOf(f.harness, spec);
    expect(priv.spectator).toBe(true);
    expect(priv.numbers.length).toBe(4);
    expect(priv.isMyTurn).toBe(false);
    expect(priv.suggestions).toEqual([]);

    const holder = currentClient(f);
    f.harness.action(holder, "ask_done");
    f.harness.action(spec, "confirm_next");
    expect(lastError(f.harness, spec)?.code).toBe("INVALID_PHASE");
    expect(state.nextNeeded).toBe(2); // 3 other participants, spectator not counted
    f.harness.action(spec, "guess", { number: 5_000_000 });
    expect(lastError(f.harness, spec)?.code).toBe("NOT_YOUR_TURN");
    // Rotation never reaches the spectator.
    const seen = new Set<string>();
    for (let i = 0; i < 8 && state.subPhase === "playing"; i++) {
      seen.add(state.currentTurnSessionId);
      if (i > 0) finishTurnByQuorum(f);
      else {
        const others = f.clients.filter((c) => c !== holder);
        f.harness.action(others[0], "confirm_next");
        f.harness.action(others[1], "confirm_next");
      }
    }
    expect(seen.has("s1")).toBe(false);
  });

  it("treats a join during assignment as a spectator (no target, not a derangement member)", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3);
    harness.action(clients[0], "start_round");
    const spec = harness.join("s1", "Tarde");
    expect(privateOf(harness, spec).spectator).toBe(true);
    expect(privateOf(harness, spec).targetSessionId).toBeUndefined();
    const targets = clients.map((c) => privateOf(harness, c).targetSessionId);
    expect(targets).not.toContain("s1");
    harness.action(spec, "submit_number", { number: 2_000_000 });
    expect(lastError(harness, spec)?.code).toBe("NOT_IN_ROUND");
    clients.forEach((c) => harness.action(c, "submit_number", { number: 2_000_000 }));
    expect(numeroState({ harness }).subPhase).toBe("playing");
  });

  it("a reconnecting seat stays a participant", async () => {
    const f = await setupNumeroPlay(3);
    f.harness.join("s1", "Espectador");
    const p2 = f.clients[1];
    f.harness.drop(p2);
    f.harness.reconnect(p2);
    expect(privateOf(f.harness, p2).spectator).toBe(false);
    expect(privateOf(f.harness, p2).numbers.length).toBe(2);
  });

  it("becomes a regular player with the next match, and results are visible to spectators", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 1 });
    const state = numeroState(f);
    f.harness.join("s1", "Espectador");
    while (state.subPhase === "playing") finishTurnByQuorum(f);
    expect(state.results.length).toBe(3);
    f.harness.send(f.clients[0], "new_round");
    expect(state.playerIds.length).toBe(4);
    expect(state.playerIds).toContain("s1");
  });

  it("Impostor still rejects joins during a round", async () => {
    const { TestPartyRoomHarness } = await import("./helpers.js");
    const harness = await TestPartyRoomHarness.create();
    const c = ["a", "b", "c"].map((n, i) => harness.join(`q${i}`, n));
    harness.send(c[0], "start_game");
    harness.action(c[0], "start_round");
    expect(() => harness.join("late", "tarde")).toThrow();
  });
});

describe("guess result window (ADR-013)", () => {
  it("starts the next turn's clock only when the 8 s result window ends", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 30 });
    const state = numeroState(f);
    const guesser = currentClient(f);
    const guessAt = Date.now();
    f.harness.action(guesser, "guess", { number: f.numbers.get(guesser.sessionId)! + 1 });
    const next = state.currentTurnSessionId;
    expect(next).not.toBe(guesser.sessionId);
    expect(state.turnStartsAt).toBe(guessAt + 8_000);
    expect(state.turnDeadline).toBe(0);
    expect(state.lastGuess.at).toBe(guessAt);
    vi.advanceTimersByTime(7_999);
    expect(state.turnDeadline).toBe(0);
    vi.advanceTimersByTime(1);
    expect(state.turnStartsAt).toBe(0);
    expect(state.turnDeadline).toBe(guessAt + 8_000 + 30_000);
    expect(state.currentTurnSessionId).toBe(next);
    // The next holder gets the full turn time.
    vi.advanceTimersByTime(29_999);
    expect(state.currentTurnSessionId).toBe(next);
    vi.advanceTimersByTime(2);
    expect(state.currentTurnSessionId).not.toBe(next);
  });

  it("blocks ask_done, guess and confirm_next during the window", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    const guesser = currentClient(f);
    f.harness.action(guesser, "guess", { number: f.numbers.get(guesser.sessionId)! + 1 });
    const holder = currentClient(f);
    const other = f.clients.find((c) => c !== holder)!;
    f.harness.action(holder, "ask_done");
    expect(lastError(f.harness, holder)?.code).toBe("TURN_NOT_STARTED");
    f.harness.action(holder, "guess", { number: f.numbers.get(holder.sessionId) });
    expect(lastError(f.harness, holder)?.code).toBe("TURN_NOT_STARTED");
    f.harness.action(other, "confirm_next");
    expect(lastError(f.harness, other)?.code).toBe("TURN_NOT_STARTED");
    expect(state.asked).toBe(false);
    vi.advanceTimersByTime(8_000);
    f.harness.action(holder, "ask_done");
    expect(state.asked).toBe(true);
  });

  it("a timer expiry without a guess has no result window", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 20 });
    const state = numeroState(f);
    vi.advanceTimersByTime(20_000);
    expect(state.turnStartsAt).toBe(0);
    expect(state.turnDeadline).toBe(Date.now() + 20_000);
  });

  it("a guess that ends the match goes straight to results", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    for (let i = 0; i < 3; i++) {
      const c = currentClient(f);
      f.harness.action(c, "guess", { number: f.numbers.get(c.sessionId) });
      vi.advanceTimersByTime(i < 2 ? 8_000 : 0);
    }
    expect(state.subPhase).toBe("results");
    expect(state.turnStartsAt).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts the grace at turn start when the next holder dropped during the window", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    const guesser = currentClient(f);
    f.harness.action(guesser, "guess", { number: f.numbers.get(guesser.sessionId)! + 1 });
    const holder = currentClient(f);
    f.harness.drop(holder);
    expect(state.graceDeadline).toBe(0);
    vi.advanceTimersByTime(8_000);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);
    vi.advanceTimersByTime(15_001);
    expect(state.currentTurnSessionId).not.toBe(holder.sessionId);
  });
});
