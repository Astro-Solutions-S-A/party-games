import { afterEach, describe, expect, it, vi } from "vitest";
import { CLUE_PHASE_SECONDS } from "../src/games/onda/OndaGame.js";
import {
  clueGiverClient,
  guesserClients,
  lastError,
  ondaState,
  playTurn,
  privateOf,
  setupOndaMatch,
} from "./ondaHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("La Onda clue-giver 15 s grace & turn timing", () => {
  it("resumes the same guessing turn with intact deadline if clue-giver returns within 15 s", async () => {
    const f = await setupOndaMatch(3, { turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);

    f.harness.action(giver, "start_guessing");
    const deadline = state.turnDeadline;
    const turnNumber = state.turnNumber;

    f.harness.drop(giver);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);

    vi.advanceTimersByTime(10_000);
    expect(state.clueGiverSessionId).toBe(giver.sessionId);

    f.harness.reconnect(giver);
    expect(state.graceDeadline).toBe(0);
    expect(state.turnDeadline).toBe(deadline);
    expect(state.turnNumber).toBe(turnNumber);

    vi.advanceTimersByTime(10_000);
    expect(state.clueGiverSessionId).toBe(giver.sessionId);
    f.harness.dispose();
  });

  it("resumes clue prep with the same spectrum and target when clue-giver returns within 15 s", async () => {
    const f = await setupOndaMatch(3);
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const spectrum = `${state.spectrumLeft}|${state.spectrumRight}`;
    const target = privateOf(f.harness, giver).target as number;

    f.harness.drop(giver);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);
    vi.advanceTimersByTime(10_000);
    f.harness.reconnect(giver);

    expect(state.subPhase).toBe("clue");
    expect(state.graceDeadline).toBe(0);
    expect(`${state.spectrumLeft}|${state.spectrumRight}`).toBe(spectrum);
    expect(privateOf(f.harness, giver).target).toBe(target);
    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("skips turn uncounted when clue-giver grace expires (both in clue and guessing) so they still play later in the round", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const firstGiver = clueGiverClient(f);

    // Drop during clue prep -> 15 s grace expires -> turn skipped uncounted
    f.harness.drop(firstGiver);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);
    vi.advanceTimersByTime(14_999);
    expect(state.clueGiverSessionId).toBe(firstGiver.sessionId);
    vi.advanceTimersByTime(2);
    expect(state.clueGiverSessionId).not.toBe(firstGiver.sessionId);
    expect(state.currentRound).toBe(1);

    // Reconnect firstGiver -> still gets a turn in round 1 (3 completed turns total!)
    f.harness.reconnect(firstGiver);
    const completedGivers: string[] = [];
    while (state.subPhase === "clue") {
      const { clueGiver } = playTurn(f, (_g, target) => target);
      completedGivers.push(clueGiver.sessionId);
    }

    expect(completedGivers.length).toBe(3);
    expect(completedGivers).toContain(firstGiver.sessionId);
    expect(state.subPhase).toBe("results");
    f.harness.dispose();
  });

  it("caps clue-giver grace at turnDeadline and skips uncounted when turn timer expires while disconnected", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 30 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);

    f.harness.action(giver, "start_guessing");
    vi.advanceTimersByTime(25_000); // 5 s left on turn
    f.harness.drop(giver);
    expect(state.graceDeadline).toBe(state.turnDeadline);

    vi.advanceTimersByTime(5_001);
    expect(state.subPhase).toBe("clue");
    expect(state.clueGiverSessionId).not.toBe(giver.sessionId);

    f.harness.reconnect(giver);
    let completed = 0;
    while (state.subPhase === "clue") {
      playTurn(f, (_g, t) => t);
      completed += 1;
    }
    expect(completed).toBe(3);
    f.harness.dispose();
  });
});

describe("La Onda guesser disconnects, spectators, and 8 s reveal window", () => {
  it("excludes disconnected guessers from the all-locked check and triggers reveal immediately", async () => {
    const f = await setupOndaMatch(4, { rounds: 1 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const [g1, g2, g3] = guesserClients(f);

    f.harness.action(giver, "start_guessing");
    expect(state.eligibleGuesserCount).toBe(3);

    f.harness.action(g1, "lock_guess", { value: 40 });
    f.harness.action(g2, "lock_guess", { value: 60 });
    expect(state.subPhase).toBe("guessing");

    // g3 disconnects -> all connected guessers (g1, g2) are locked -> immediate reveal!
    f.harness.drop(g3);
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.guesses.length).toBe(2);
    f.harness.dispose();
  });

  it("admits mid-match joiners as spectators and promotes them to players on the next match", async () => {
    const f = await setupOndaMatch(3, { rounds: 1 });
    const state = ondaState(f);
    const spec = f.harness.join("s1", "Espectador");

    expect(Array.from(state.spectatorIds)).toContain("s1");
    expect(Array.from(state.playerIds)).not.toContain("s1");
    expect(privateOf(f.harness, spec)).toMatchObject({
      spectator: true,
      role: "spectator",
      target: null,
      myLockedGuess: null,
    });

    // Spectator cannot lock guesses or redraw
    const giver = clueGiverClient(f);
    f.harness.action(giver, "start_guessing");
    f.harness.action(spec, "lock_guess", { value: 50 });
    expect(lastError(f.harness, spec)?.code).toBe("SPECTATOR_CANNOT_PLAY");
    expect(state.eligibleGuesserCount).toBe(2);

    // Finish round 1 -> spectator never becomes clue-giver and is not in match results
    for (const g of guesserClients(f)) {
      f.harness.action(g, "lock_guess", { value: 50 });
    }
    vi.advanceTimersByTime(8_000);
    while (state.subPhase === "clue") {
      expect(state.clueGiverSessionId).not.toBe("s1");
      playTurn(f, () => 50);
    }
    expect(state.subPhase).toBe("results");
    expect(state.result.entries.map((e) => e.sessionId)).not.toContain("s1");

    // Next match promotes spectator to full player!
    f.harness.send(f.clients[0], "new_round");
    expect(state.playerIds.length).toBe(4);
    expect(Array.from(state.playerIds)).toContain("s1");
    expect(state.spectatorIds.length).toBe(0);
    f.harness.dispose();
  });

  it("enforces the 8 s reveal window before next turn and leaves zero dangling timers on finish, lobby, or dispose", async () => {
    const f = await setupOndaMatch(3, { rounds: 1 });
    const state = ondaState(f);
    const firstGiver = clueGiverClient(f);
    const revealAt = Date.now();

    playTurn(f, (_g, t) => t, false);
    expect(state.subPhase).toBe("reveal");
    expect(state.turnStartsAt).toBe(revealAt + 8_000);
    expect(state.turnDeadline).toBe(0);

    // Cannot start next turn during 8 s reveal window
    vi.advanceTimersByTime(7_999);
    expect(state.subPhase).toBe("reveal");
    expect(state.clueGiverSessionId).toBe(firstGiver.sessionId);

    // At 8 s, transitions to next clue-giver in "clue" with the 45 s clue countdown armed (ADR-015)
    vi.advanceTimersByTime(1);
    expect(state.subPhase).toBe("clue");
    expect(state.turnStartsAt).toBe(0);
    expect(state.turnSecondsTotal).toBe(CLUE_PHASE_SECONDS);
    expect(state.serverTime).toBe(Date.now());
    expect(state.turnDeadline).toBe(Date.now() + CLUE_PHASE_SECONDS * 1_000);
    expect(state.graceDeadline).toBe(0);
    expect(state.clueGiverSessionId).not.toBe(firstGiver.sessionId);
    expect(state.lastReveal.target).toBe(-1);

    // Return to lobby clears all timers cleanly
    f.harness.action(clueGiverClient(f), "start_guessing");
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    f.harness.send(f.clients[0], "return_to_lobby");
    expect(f.harness.room.state.phase).toBe("lobby");
    expect(state.subPhase).toBe("idle");
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });

  it("ends match with not_enough_players if permanent departures leave fewer than 2 participants", async () => {
    const f = await setupOndaMatch(3, { rounds: 2 });
    const state = ondaState(f);
    const [g1, g2] = guesserClients(f);

    f.harness.leaveConsented(g1);
    expect(state.subPhase).toBe("clue");
    expect(state.playerIds.length).toBe(2);

    f.harness.leaveConsented(g2);
    expect(f.harness.room.state.phase).toBe("results");
    expect(state.subPhase).toBe("results");
    expect(state.result.reason).toBe("not_enough_players");
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });
});
