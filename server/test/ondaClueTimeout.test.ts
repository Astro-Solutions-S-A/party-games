import { afterEach, describe, expect, it, vi } from "vitest";
import { CLUE_PHASE_SECONDS as GAME_CLUE_PHASE_SECONDS } from "../src/games/onda/OndaGame.js";
import { CLUE_PHASE_SECONDS } from "../src/games/onda/phases/turnPhase.js";
import {
  clueGiverClient,
  lastError,
  ondaState,
  playTurn,
  privateOf,
  setupOndaMatch,
} from "./ondaHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("La Onda clue phase 45 s timeout (ADR-015)", () => {
  it("exports CLUE_PHASE_SECONDS = 45 and arms the 45 s clue countdown on entering clue phase", async () => {
    expect(CLUE_PHASE_SECONDS).toBe(45);
    expect(GAME_CLUE_PHASE_SECONDS).toBe(45);

    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 90 });
    const state = ondaState(f);
    const now = Date.now();

    expect(state.subPhase).toBe("clue");
    expect(state.turnSecondsTotal).toBe(45);
    expect(state.turnDeadline).toBe(now + 45_000);
    expect(state.serverTime).toBe(now);
    expect(state.turnStartsAt).toBe(0);
    expect(state.graceDeadline).toBe(0);
    expect(vi.getTimerCount()).toBe(1);

    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("auto-starts guessing at 45 s and reveals after config.turnSeconds if nobody locks", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const target = privateOf(f.harness, giver).target as number;

    vi.advanceTimersByTime(44_999);
    expect(state.subPhase).toBe("clue");

    vi.advanceTimersByTime(1);
    const guessingStart = Date.now();
    expect(state.subPhase).toBe("guessing");
    expect(state.clueGiverSessionId).toBe(giver.sessionId);
    expect(state.turnSecondsTotal).toBe(60);
    expect(state.serverTime).toBe(guessingStart);
    expect(state.turnDeadline).toBe(guessingStart + 60_000);
    expect(state.turnStartsAt).toBe(0);
    expect(state.graceDeadline).toBe(0);
    expect(privateOf(f.harness, giver).subPhase).toBe("guessing");

    vi.advanceTimersByTime(59_999);
    expect(state.subPhase).toBe("guessing");

    vi.advanceTimersByTime(1);
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.target).toBe(target);
    expect(state.lastReveal.clueGiverPoints).toBe(0);

    // After 8 s reveal window, next clue-giver gets a fresh 45 s clue timer
    vi.advanceTimersByTime(8_000);
    expect(state.subPhase).toBe("clue");
    expect(state.clueGiverSessionId).not.toBe(giver.sessionId);
    expect(state.turnSecondsTotal).toBe(45);
    expect(state.turnDeadline).toBe(Date.now() + 45_000);

    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cancels the 45 s clue timer when start_guessing is pressed early without double-triggering", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);

    vi.advanceTimersByTime(10_000);
    expect(state.subPhase).toBe("clue");

    f.harness.action(giver, "start_guessing");
    const guessingDeadline = state.turnDeadline;
    expect(state.subPhase).toBe("guessing");
    expect(state.turnSecondsTotal).toBe(60);
    expect(guessingDeadline).toBe(Date.now() + 60_000);
    expect(vi.getTimerCount()).toBe(1);

    // Advance past the original 45 s mark (35 s -> t=45 s, then +10 s -> t=55 s)
    vi.advanceTimersByTime(45_000);
    expect(state.subPhase).toBe("guessing");
    expect(state.turnDeadline).toBe(guessingDeadline);

    // Remaining 15 s of the 60 s guessing timer triggers reveal
    vi.advanceTimersByTime(15_000);
    expect(state.subPhase).toBe("reveal");

    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects redraw_spectrum after auto-start at 45 s and keeps clue deadline on early redraw", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const clueDeadline = state.turnDeadline;

    // Auto-start without ever using redraw -> redraw_spectrum rejected with INVALID_PHASE
    vi.advanceTimersByTime(45_000);
    expect(state.subPhase).toBe("guessing");
    expect(state.redrawUsed).toBe(false);

    f.harness.action(giver, "redraw_spectrum");
    expect(lastError(f.harness, giver)?.code).toBe("INVALID_PHASE");
    expect(state.redrawUsed).toBe(false);

    // Next turn: redraw during clue does not reset the 45 s clue deadline
    vi.advanceTimersByTime(60_000 + 8_000);
    expect(state.subPhase).toBe("clue");
    const nextGiver = clueGiverClient(f);
    const nextClueDeadline = state.turnDeadline;
    expect(nextClueDeadline).not.toBe(clueDeadline);

    vi.advanceTimersByTime(20_000);
    f.harness.action(nextGiver, "redraw_spectrum");
    expect(state.redrawUsed).toBe(true);
    expect(state.turnDeadline).toBe(nextClueDeadline);

    vi.advanceTimersByTime(25_000);
    expect(state.subPhase).toBe("guessing");

    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps remaining clue countdown on reconnect within 15 s and auto-starts at 45 s", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const clueDeadline = state.turnDeadline;

    vi.advanceTimersByTime(10_000);
    f.harness.drop(giver);
    expect(state.graceDeadline).toBe(Date.now() + 15_000);
    expect(state.turnDeadline).toBe(clueDeadline);

    vi.advanceTimersByTime(10_000);
    f.harness.reconnect(giver);
    expect(state.subPhase).toBe("clue");
    expect(state.clueGiverSessionId).toBe(giver.sessionId);
    expect(state.graceDeadline).toBe(0);
    expect(state.turnDeadline).toBe(clueDeadline);

    // 25 s remain on the original 45 s clue countdown
    vi.advanceTimersByTime(24_999);
    expect(state.subPhase).toBe("clue");
    vi.advanceTimersByTime(1);
    expect(state.subPhase).toBe("guessing");
    expect(state.clueGiverSessionId).toBe(giver.sessionId);

    f.harness.dispose();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("caps grace at the 45 s clue deadline when clue-giver disconnects with < 15 s left and skips uncounted", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const clueDeadline = state.turnDeadline;

    vi.advanceTimersByTime(40_000); // 5 s left on clue phase
    f.harness.drop(giver);
    expect(state.graceDeadline).toBe(clueDeadline);
    expect(state.graceDeadline - Date.now()).toBe(5_000);

    vi.advanceTimersByTime(4_999);
    expect(state.subPhase).toBe("clue");
    expect(state.clueGiverSessionId).toBe(giver.sessionId);

    // At 45 s: still disconnected -> skipped uncounted (NOT auto-started into guessing!)
    vi.advanceTimersByTime(1);
    expect(state.subPhase).toBe("clue");
    expect(state.clueGiverSessionId).not.toBe(giver.sessionId);
    expect(state.graceDeadline).toBe(0);
    expect(state.turnDeadline).toBe(Date.now() + 45_000);

    // Reconnect skipped clue-giver -> still gets their turn in round 1 (all 3 play)
    f.harness.reconnect(giver);
    const completedGivers: string[] = [];
    while (state.subPhase === "clue") {
      const { clueGiver } = playTurn(f, (_g, target) => target);
      completedGivers.push(clueGiver.sessionId);
    }

    expect(completedGivers).toHaveLength(3);
    expect(completedGivers).toContain(giver.sessionId);
    expect(state.subPhase).toBe("results");
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });

  it("leaves zero dangling timers when returning to lobby during clue phase or finishing a match", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 60 });
    const state = ondaState(f);
    expect(state.subPhase).toBe("clue");
    expect(vi.getTimerCount()).toBe(1);

    f.harness.send(f.clients[0], "return_to_lobby");
    expect(f.harness.room.state.phase).toBe("lobby");
    expect(state.subPhase).toBe("idle");
    expect(vi.getTimerCount()).toBe(0);

    // Restart and play through match end via auto-start + timeout
    f.harness.send(f.clients[0], "start_game");
    f.harness.action(f.clients[0], "start_round");
    for (let i = 0; i < 3; i++) {
      expect(state.subPhase).toBe("clue");
      vi.advanceTimersByTime(45_000);
      expect(state.subPhase).toBe("guessing");
      vi.advanceTimersByTime(60_000);
      expect(state.subPhase).toBe("reveal");
      vi.advanceTimersByTime(8_000);
    }
    expect(state.subPhase).toBe("results");
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });
});
