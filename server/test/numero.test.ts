import { afterEach, describe, expect, it, vi } from "vitest";
import { GAME_CATALOG } from "../src/games/catalog.js";
import { buildDerangement } from "../src/games/numero/derangement.js";
import { NUMERO_THEMES } from "../src/games/numero/themes.js";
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

describe("El número catalog and config", () => {
  it("is enabled in the catalog without badge", () => {
    const entry = GAME_CATALOG.find((g) => g.id === "el-numero")!;
    expect(entry.enabled).toBe(true);
    expect(entry.badge).toBe("");
  });

  it("offers at least 4 Spanish themes and shows the label in state", async () => {
    expect(NUMERO_THEMES.length).toBeGreaterThanOrEqual(4);
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    const state = harness.room.state.numero;
    expect(state.themes.length).toBe(NUMERO_THEMES.length);
    expect(state.themeLabel).toBe("Edad");
    harness.action(clients[0], "update_config", { themeId: "personalizado", customLabel: "Altura en cm" });
    expect(state.themeLabel).toBe("Altura en cm");
  });

  it("validates the range, points, time and rounds, and is host-only", async () => {
    const { harness, clients } = await setupNumeroLobby(3);
    const config = harness.room.state.numero.config;
    harness.action(clients[0], "update_config", { minNumber: 50, maxNumber: 50 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_RANGE");
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_RANGE");
    harness.action(clients[0], "update_config", { pointsCorrect: 0 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_CONFIG");
    harness.action(clients[0], "update_config", { turnSeconds: 5 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_CONFIG");
    harness.action(clients[0], "update_config", { maxRounds: 1.5 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_CONFIG");
    harness.action(clients[0], "update_config", { themeId: "nope" });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_THEME");
    expect(config.minNumber).toBe(1_000_000);
    harness.action(clients[1], "update_config", { pointsCorrect: 99 });
    expect(lastError(harness, clients[1])?.code).toBe("HOST_ONLY");
    harness.action(clients[0], "update_config", { pointsCorrect: 7, pointsWrong: 3, turnSeconds: 30, maxRounds: 2 });
    expect([config.pointsCorrect, config.pointsWrong, config.turnSeconds, config.maxRounds]).toEqual([7, 3, 30, 2]);
  });

  it("refuses to start with an empty custom label", async () => {
    const { harness, clients } = await setupNumeroLobby(3, {}, undefined, false);
    harness.action(clients[0], "update_config", { themeId: "personalizado" });
    harness.action(clients[0], "start_round");
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_THEME_LABEL");
    expect(harness.room.state.phase).toBe("config");
  });
});

describe("derangement", () => {
  it.each(Array.from({ length: 10 }, (_, i) => i + 3))("is valid for %i players", (n) => {
    for (let trial = 0; trial < 30; trial++) {
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const map = buildDerangement(ids, Math.random);
      expect(map.size).toBe(n);
      const targets = new Set(map.values());
      expect(targets.size).toBe(n);
      for (const [assigner, target] of map) {
        expect(assigner).not.toBe(target);
        expect(ids).toContain(target);
      }
    }
  });
});

describe("assignment phase", () => {
  it("tells each assigner who they assign to, rejects out-of-range, and starts when all submitted", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(4);
    harness.action(clients[0], "start_round");
    const state = numeroState({ harness });
    expect(state.subPhase).toBe("assignment");
    expect(harness.room.state.phase).toBe("round");

    const targets = clients.map((c) => privateOf(harness, c).targetSessionId);
    expect(new Set(targets).size).toBe(4);
    clients.forEach((c, i) => expect(targets[i]).not.toBe(c.sessionId));

    harness.action(clients[0], "submit_number", { number: 5 });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_OUT_OF_RANGE");
    harness.action(clients[0], "submit_number", { number: 2_000_000.5 });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_OUT_OF_RANGE");
    harness.action(clients[0], "submit_number", { number: "2000000" });
    expect(lastError(harness, clients[0])?.code).toBe("NUMBER_OUT_OF_RANGE");
    expect(state.submittedIds.length).toBe(0);

    clients.forEach((c) => harness.action(c, "submit_number", { number: 2_000_000 }));
    expect(state.subPhase).toBe("playing");
    harness.action(clients[0], "submit_number", { number: 2_000_001 });
    expect(lastError(harness, clients[0])?.code).toBe("INVALID_PHASE");
  });

  it("accepts questions through the shared entry parser (limits, duplicates)", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3);
    harness.action(clients[0], "start_round");
    harness.action(clients[0], "submit_questions", { text: "¿Es mayor que yo?, ¿Se usa a diario?;\n¿Es mayor que yo?" });
    expect(privateOf(harness, clients[0]).myQuestions).toEqual(["¿Es mayor que yo?", "¿Se usa a diario?"]);
    harness.action(clients[1], "submit_questions", { text: "¿ES MAYOR QUE YO?" });
    expect(lastError(harness, clients[1])?.code).toBe("QUESTION_DUPLICATE");
    harness.action(clients[1], "submit_questions", { text: "x".repeat(121) });
    expect(lastError(harness, clients[1])?.code).toBe("QUESTION_INVALID");
    expect(numeroState({ harness }).totalQuestions).toBe(2);
    harness.action(clients[0], "remove_question", { text: "¿Se usa a diario?" });
    expect(numeroState({ harness }).totalQuestions).toBe(1);
  });

  it("starts play without a disconnected player's submission and fills their target's number", async () => {
    const f = await setupNumeroPlay(3, {}, ["p3"]);
    expect(numeroState(f).subPhase).toBe("assignment");
    f.harness.drop(f.clients[2]);
    expect(numeroState(f).subPhase).toBe("playing");
    const p3Assigned = [...f.clients].find((c) => privateOf(f.harness, c).targetSessionId !== undefined);
    expect(p3Assigned).toBeDefined();
  });

  it("contracts the cycle when a player leaves during assignment and cancels below 3 players", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(4);
    harness.action(clients[0], "start_round");
    harness.leaveConsented(clients[3]);
    const state = numeroState({ harness });
    expect(state.playerIds.length).toBe(3);
    const targets = [0, 1, 2].map((i) => privateOf(harness, clients[i]).targetSessionId);
    expect(new Set(targets).size).toBe(3);
    targets.forEach((t, i) => expect(t).not.toBe(clients[i].sessionId));
    harness.leaveConsented(clients[2]);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("not_enough_players");
  });
});

describe("play phase", () => {
  it("never sends a player's own number to them (state or messages)", async () => {
    const f = await setupNumeroPlay(4);
    const state = numeroState(f);
    expect(state.subPhase).toBe("playing");
    const serialized = JSON.stringify(f.harness.room.state.toJSON());
    for (const client of f.clients) {
      const own = f.numbers.get(client.sessionId)!;
      expect(serialized).not.toContain(String(own));
      const priv = privateOf(f.harness, client);
      expect(priv.numbers.map((n: any) => n.sessionId)).not.toContain(client.sessionId);
      for (const msg of client.sentMessages) {
        expect(JSON.stringify(msg)).not.toContain(String(own));
      }
      // Sees everybody else's number.
      expect(priv.numbers.length).toBe(3);
      for (const n of priv.numbers) {
        expect(n.number).toBe(f.numbers.get(n.sessionId));
      }
    }
    expect(state.results.length).toBe(0);
  });

  it("gives suggestions (max 3) only to the player in turn", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupNumeroLobby(3);
    harness.action(clients[0], "start_round");
    harness.action(clients[0], "submit_questions", { text: "a1, a2, a3, a4, a5" });
    clients.forEach((c) => harness.action(c, "submit_number", { number: 2_000_000 }));
    const f = { harness, clients, numbers: new Map<string, number>() };
    const current = currentClient(f);
    expect(privateOf(harness, current).suggestions.length).toBe(3);
    for (const other of clients.filter((c) => c !== current)) {
      expect(privateOf(harness, other).suggestions).toEqual([]);
    }
  });

  it("scores a correct guess, retires the player and ends their turn", async () => {
    const f = await setupNumeroPlay(4, { pointsCorrect: 12, pointsWrong: 4 });
    const state = numeroState(f);
    const guesser = currentClient(f);
    f.harness.action(guesser, "guess", { number: f.numbers.get(guesser.sessionId) });
    expect(f.harness.room.state.players.get(guesser.sessionId)!.score).toBe(12 + 8); // base + 2 x 4 unused rounds
    expect(state.retiredIds).toContain(guesser.sessionId);
    expect(state.attempts.get(guesser.sessionId)).toBe(1);
    expect(state.currentTurnSessionId).not.toBe(guesser.sessionId);
    expect(state.lastGuess.correct).toBe(true);
    expect(state.lastGuess.value).toBe(-1);
  });

  it("subtracts points on a wrong guess and ends the turn", async () => {
    const f = await setupNumeroPlay(3, { pointsWrong: 4 });
    const state = numeroState(f);
    const guesser = currentClient(f);
    f.harness.action(guesser, "guess", { number: f.numbers.get(guesser.sessionId)! + 1 });
    expect(f.harness.room.state.players.get(guesser.sessionId)!.score).toBe(-4);
    expect(state.retiredIds.length).toBe(0);
    expect(state.currentTurnSessionId).not.toBe(guesser.sessionId);
    expect(state.lastGuess.correct).toBe(false);
  });

  it("rejects out-of-range or non-integer guesses without consuming the turn", async () => {
    const f = await setupNumeroPlay(3);
    const guesser = currentClient(f);
    for (const bad of [1, 99_999_999, 2_000_000.5, "x", null]) {
      f.harness.action(guesser, "guess", { number: bad });
      expect(lastError(f.harness, guesser)?.code).toBe("GUESS_OUT_OF_RANGE");
    }
    expect(numeroState(f).currentTurnSessionId).toBe(guesser.sessionId);
    expect(numeroState(f).attempts.get(guesser.sessionId)).toBe(0);
    const other = f.clients.find((c) => c !== guesser)!;
    f.harness.action(other, "guess", { number: 2_000_000 });
    expect(lastError(f.harness, other)?.code).toBe("NOT_YOUR_TURN");
  });

  it("a guess replaces the question: cannot guess after 'Ya pregunté'", async () => {
    const f = await setupNumeroPlay(3);
    const current = currentClient(f);
    f.harness.action(current, "ask_done");
    f.harness.action(current, "guess", { number: 2_000_000 });
    expect(lastError(f.harness, current)?.code).toBe("ALREADY_ASKED");
  });

  it("advances on 'Siguiente' only after a majority of the other players confirm", async () => {
    const f = await setupNumeroPlay(5);
    const state = numeroState(f);
    const first = currentClient(f);
    const others = f.clients.filter((c) => c !== first);
    f.harness.action(others[0], "confirm_next");
    expect(lastError(f.harness, others[0])?.code).toBe("NOT_ASKED_YET");
    f.harness.action(first, "ask_done");
    expect(state.nextNeeded).toBe(3);
    f.harness.action(others[0], "confirm_next");
    f.harness.action(others[1], "confirm_next");
    expect(state.currentTurnSessionId).toBe(first.sessionId);
    f.harness.action(others[2], "confirm_next");
    expect(state.currentTurnSessionId).not.toBe(first.sessionId);
    expect(state.asked).toBe(false);
  });

  it("quorum counts only connected players and re-evaluates on drops", async () => {
    const f = await setupNumeroPlay(5);
    const state = numeroState(f);
    const first = currentClient(f);
    const others = f.clients.filter((c) => c !== first);
    f.harness.action(first, "ask_done");
    f.harness.action(others[0], "confirm_next");
    expect(state.nextNeeded).toBe(3);
    // A confirmed player that disconnects no longer counts.
    f.harness.action(others[2], "confirm_next");
    f.harness.drop(others[2]);
    expect(state.currentTurnSessionId).toBe(first.sessionId);
    f.harness.drop(others[3]);
    expect(state.nextNeeded).toBe(2);
    expect(state.currentTurnSessionId).toBe(first.sessionId);
    f.harness.action(others[1], "confirm_next");
    expect(state.currentTurnSessionId).not.toBe(first.sessionId);
  });

  it("auto-advances when the turn timer expires and exposes the deadline", async () => {
    const f = await setupNumeroPlay(3, { turnSeconds: 20 });
    const state = numeroState(f);
    const first = state.currentTurnSessionId;
    expect(state.turnDeadline - state.serverTime).toBe(20_000);
    vi.advanceTimersByTime(19_999);
    expect(state.currentTurnSessionId).toBe(first);
    vi.advanceTimersByTime(2);
    expect(state.currentTurnSessionId).not.toBe(first);
    expect(state.turnNumber).toBe(2);
  });

  it("skips the turn when the holder disconnects and resumes after reconnect", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    const first = currentClient(f);
    f.harness.drop(first);
    vi.advanceTimersByTime(15_001);
    expect(state.currentTurnSessionId).not.toBe(first.sessionId);
    expect(state.currentTurnSessionId).not.toBe("");
    f.harness.reconnect(first);
    expect(privateOf(f.harness, first).numbers.length).toBe(2);
  });

  it("holds the turn when nobody eligible is connected and resumes on reconnect", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    for (const c of f.clients) f.harness.drop(c);
    vi.advanceTimersByTime(15_001);
    expect(state.currentTurnSessionId).toBe("");
    f.harness.reconnect(f.clients[1]);
    expect(state.currentTurnSessionId).toBe("p2");
  });

  it("skips retired players in rotation but keeps them as quorum voters", async () => {
    const f = await setupNumeroPlay(4, { maxRounds: 10 });
    const state = numeroState(f);
    const retiree = currentClient(f);
    f.harness.action(retiree, "guess", { number: f.numbers.get(retiree.sessionId) });
    vi.advanceTimersByTime(8_000);
    const seen = new Set<string>();
    for (let i = 0; i < 6; i++) {
      seen.add(state.currentTurnSessionId);
      expect(state.currentTurnSessionId).not.toBe(retiree.sessionId);
      if (i === 0) {
        f.harness.action(currentClient(f), "ask_done");
        expect(state.nextNeeded).toBe(2);
        f.harness.action(retiree, "confirm_next");
        f.harness.action(f.clients.find((c) => c !== retiree && c.sessionId !== state.currentTurnSessionId)!, "confirm_next");
      } else {
        finishTurnByQuorum(f);
      }
    }
    expect(seen.size).toBe(3);
  });
});

describe("end of match", () => {
  it("ends when all players guessed and reveals numbers, assigners, attempts, points", async () => {
    const f = await setupNumeroPlay(3, { pointsCorrect: 10, pointsWrong: 2, lastChance: false });
    const state = numeroState(f);
    const first = currentClient(f);
    f.harness.action(first, "guess", { number: f.numbers.get(first.sessionId)! + 1 });
    vi.advanceTimersByTime(8_000);
    while (state.subPhase === "playing") {
      const c = currentClient(f);
      f.harness.action(c, "guess", { number: f.numbers.get(c.sessionId) });
      vi.advanceTimersByTime(8_000);
    }
    expect(f.harness.room.state.phase).toBe("results");
    expect(state.endReason).toBe("all_guessed");
    expect(state.results.length).toBe(3);
    for (const entry of state.results) {
      expect(entry.number).toBe(f.numbers.get(entry.sessionId));
      expect(entry.assignerName).toMatch(/^Jugador\d$/);
      expect(entry.assignerSessionId).not.toBe(entry.sessionId);
      expect(entry.guessed).toBe(true);
      expect(entry.attempts).toBeGreaterThanOrEqual(1);
    }
    const firstEntry = state.results.find((e) => e.sessionId === first.sessionId)!;
    expect(firstEntry.attempts).toBe(2);
    expect(firstEntry.score).toBe(10 + 6 - 2); // guessed in round 2: bonus 2 x 3
    expect(state.turnDeadline).toBe(0);
  });

  it("ends after max rounds when players only ask", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 2 });
    const state = numeroState(f);
    const order: string[] = [];
    while (state.subPhase === "playing") {
      order.push(state.currentTurnSessionId);
      expect(state.currentRound).toBeLessThanOrEqual(2);
      finishTurnByQuorum(f);
    }
    expect(order.length).toBe(6);
    expect(new Set(order.slice(0, 3)).size).toBe(3);
    expect(f.harness.room.state.phase).toBe("results");
    expect(state.endReason).toBe("max_rounds");
    expect(state.results.every((e) => !e.guessed)).toBe(true);
  });

  it("a player leaving during play ends the match when only one is left", async () => {
    const f = await setupNumeroPlay(3);
    const state = numeroState(f);
    f.harness.leaveConsented(f.clients[0]);
    f.harness.leaveConsented(f.clients[1]);
    expect(state.subPhase).toBe("results");
    expect(state.endReason).toBe("not_enough_players");
  });

  it("new_round restarts assignment with scores kept; return_to_lobby clears the timer", async () => {
    const f = await setupNumeroPlay(3, { maxRounds: 1 });
    const state = numeroState(f);
    const g = currentClient(f);
    f.harness.action(g, "guess", { number: f.numbers.get(g.sessionId) });
    vi.advanceTimersByTime(8_000);
    while (state.subPhase === "playing") finishTurnByQuorum(f);
    const score = f.harness.room.state.players.get(g.sessionId)!.score;
    f.harness.send(f.clients[0], "new_round");
    expect(state.subPhase).toBe("assignment");
    expect(state.results.length).toBe(0);
    expect(f.harness.room.state.players.get(g.sessionId)!.score).toBe(score);
    f.harness.send(f.clients[0], "return_to_lobby");
    expect(f.harness.room.state.phase).toBe("lobby");
    expect(vi.getTimerCount()).toBe(0);
  });
});
