import { afterEach, describe, expect, it, vi } from "vitest";
import { computeClueGiverPoints, scoreOndaDistance } from "../src/games/onda/ondaScoring.js";
import { ONDA_SPECTRA, drawSpectrum } from "../src/games/onda/spectra.js";
import {
  clueGiverClient,
  guesserClients,
  lastError,
  ondaState,
  playTurn,
  privateOf,
  setupOndaConfig,
  setupOndaMatch,
} from "./ondaHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("La Onda deck & scoring helpers", () => {
  it("provides at least 40 unique Spanish spectra and never repeats within a match", () => {
    expect(ONDA_SPECTRA.length).toBeGreaterThanOrEqual(40);
    const ids = new Set(ONDA_SPECTRA.map((s) => s.id));
    expect(ids.size).toBe(ONDA_SPECTRA.length);
    for (const s of ONDA_SPECTRA) {
      expect(s.leftLabel.trim().length).toBeGreaterThan(0);
      expect(s.rightLabel.trim().length).toBeGreaterThan(0);
      expect(s.leftLabel).not.toBe(s.rightLabel);
    }

    const used = new Set<string>();
    const drawn: string[] = [];
    for (let i = 0; i < ONDA_SPECTRA.length; i++) {
      drawn.push(drawSpectrum(used, () => 0).id);
    }
    expect(new Set(drawn).size).toBe(ONDA_SPECTRA.length);
  });

  it("scores proximity tiers at exact boundaries and rounds clue-giver average", () => {
    expect(scoreOndaDistance(0)).toBe(20);
    expect(scoreOndaDistance(3)).toBe(20);
    expect(scoreOndaDistance(4)).toBe(15);
    expect(scoreOndaDistance(8)).toBe(15);
    expect(scoreOndaDistance(9)).toBe(10);
    expect(scoreOndaDistance(15)).toBe(10);
    expect(scoreOndaDistance(16)).toBe(5);
    expect(scoreOndaDistance(25)).toBe(5);
    expect(scoreOndaDistance(26)).toBe(0);
    expect(scoreOndaDistance(100)).toBe(0);

    expect(computeClueGiverPoints([])).toBe(0);
    expect(computeClueGiverPoints([20, 15])).toBe(18);
    expect(computeClueGiverPoints([15, 0])).toBe(8);
    expect(computeClueGiverPoints([5, 0, 0])).toBe(2);
  });
});

describe("La Onda config & redraw rules", () => {
  it("exposes defaults and enforces host-only atomic bounds validation", async () => {
    const f = await setupOndaConfig(3);
    const state = ondaState(f);
    expect(state.subPhase).toBe("config");
    expect(state.config.rounds).toBe(2);
    expect(state.config.turnSeconds).toBe(90);

    // Non-host rejected
    f.harness.action(f.clients[1], "update_config", { rounds: 3 });
    expect(lastError(f.harness, f.clients[1])?.code).toBe("HOST_ONLY");

    // Out-of-bounds rejected atomically
    f.harness.action(f.clients[0], "update_config", { rounds: 4, turnSeconds: 20 });
    expect(lastError(f.harness, f.clients[0])?.code).toBe("INVALID_CONFIG");
    expect(state.config.rounds).toBe(2);
    expect(state.config.turnSeconds).toBe(90);

    f.harness.action(f.clients[0], "update_config", { rounds: 6 });
    expect(lastError(f.harness, f.clients[0])?.code).toBe("INVALID_CONFIG");

    // Valid update
    f.harness.action(f.clients[0], "update_config", { rounds: 5, turnSeconds: 300 });
    expect(state.config.rounds).toBe(5);
    expect(state.config.turnSeconds).toBe(300);
    f.harness.dispose();
  });

  it("allows redraw once per turn before timer starts, rejects second redraw and post-timer redraw", async () => {
    const f = await setupOndaMatch(3);
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const guesser = guesserClients(f)[0];
    const firstSpectrum = `${state.spectrumLeft}|${state.spectrumRight}`;

    // Non-clue-giver rejected
    f.harness.action(guesser, "redraw_spectrum");
    expect(lastError(f.harness, guesser)?.code).toBe("NOT_CLUE_GIVER");
    expect(state.redrawUsed).toBe(false);

    // First redraw succeeds with a new spectrum
    f.harness.action(giver, "redraw_spectrum");
    expect(state.redrawUsed).toBe(true);
    expect(`${state.spectrumLeft}|${state.spectrumRight}`).not.toBe(firstSpectrum);

    // Second redraw rejected
    f.harness.action(giver, "redraw_spectrum");
    expect(lastError(f.harness, giver)?.code).toBe("REDRAW_ALREADY_USED");

    // Start guessing -> redraw rejected by phase
    f.harness.action(giver, "start_guessing");
    expect(state.subPhase).toBe("guessing");
    f.harness.action(giver, "redraw_spectrum");
    expect(lastError(f.harness, giver)?.code).toBe("INVALID_PHASE");
    f.harness.dispose();
  });
});

describe("La Onda secrecy, locking, and reveal", () => {
  it("never leaks target or other guessers' positions before reveal (including on reconnect & private_state request)", async () => {
    const f = await setupOndaMatch(4);
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const guessers = guesserClients(f);
    const spectator = f.harness.join("s1", "Miron");

    const giverPriv = privateOf(f.harness, giver);
    expect(giverPriv.role).toBe("clue_giver");
    expect(typeof giverPriv.target).toBe("number");
    expect(giverPriv.target).toBeGreaterThanOrEqual(0);
    expect(giverPriv.target).toBeLessThanOrEqual(100);
    expect(state.lastReveal.target).toBe(-1);

    // Guessers and spectator never receive target in clue phase
    for (const c of [...guessers, spectator]) {
      expect(privateOf(f.harness, c).target).toBeNull();
    }

    // Enter guessing and have guesser[0] lock a distinctive position
    f.harness.action(giver, "start_guessing");
    f.harness.action(guessers[0], "lock_guess", { value: 77 });

    // Re-locking rejected; clue-giver locking rejected; invalid values rejected
    f.harness.action(guessers[0], "lock_guess", { value: 12 });
    expect(lastError(f.harness, guessers[0])?.code).toBe("ALREADY_LOCKED");
    f.harness.action(giver, "lock_guess", { value: 50 });
    expect(lastError(f.harness, giver)?.code).toBe("CLUE_GIVER_CANNOT_GUESS");
    for (const bad of [-1, 101, 50.5, "50"]) {
      f.harness.action(guessers[1], "lock_guess", { value: bad });
      expect(lastError(f.harness, guessers[1])?.code).toBe("INVALID_GUESS");
    }

    // State shows locked count but NEVER positions or target
    expect(Array.from(state.lockedGuesserIds)).toEqual([guessers[0].sessionId]);
    expect(state.eligibleGuesserCount).toBe(3);
    expect(state.lastReveal.target).toBe(-1);
    expect(state.lastReveal.guesses.length).toBe(0);

    // Guesser[0] sees own locked guess; nobody else sees 77 or target
    expect(privateOf(f.harness, guessers[0]).myLockedGuess).toBe(77);
    f.harness.send(guessers[1], "request_private_state");
    expect(privateOf(f.harness, guessers[1]).myLockedGuess).toBeNull();
    expect(privateOf(f.harness, guessers[1]).target).toBeNull();
    expect(privateOf(f.harness, spectator).myLockedGuess).toBeNull();
    expect(privateOf(f.harness, spectator).target).toBeNull();

    // Reconnecting guesser still does NOT receive target or others' guesses
    f.harness.drop(guessers[1]);
    f.harness.reconnect(guessers[1]);
    expect(privateOf(f.harness, guessers[1]).target).toBeNull();
    expect(privateOf(f.harness, guessers[1]).myLockedGuess).toBeNull();
    f.harness.dispose();
  });

  it("reveals on timeout, scores unlocked guessers 0, and awards rounded average to clue-giver", async () => {
    const f = await setupOndaMatch(4, { rounds: 1, turnSeconds: 45 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const guessers = guesserClients(f);
    const target = privateOf(f.harness, giver).target as number;

    f.harness.action(giver, "start_guessing");
    // Guesser 0 locks at distance 6 (15 pts), guesser 1 & 2 leave unlocked (0 pts each)
    const guessNear = target >= 6 ? target - 6 : target + 6;
    f.harness.action(guessers[0], "lock_guess", { value: guessNear });

    vi.advanceTimersByTime(45_000);
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.target).toBe(target);
    // Average of [15, 0, 0] = 5
    expect(state.lastReveal.clueGiverPoints).toBe(5);
    expect(f.harness.room.state.players.get(giver.sessionId)?.score).toBe(5);
    expect(f.harness.room.state.players.get(guessers[0].sessionId)?.score).toBe(15);

    const unlockedEntries = Array.from(state.lastReveal.guesses).filter((g) => !g.locked);
    expect(unlockedEntries.length).toBe(2);
    for (const u of unlockedEntries) {
      expect(u.guess).toBe(-1);
      expect(u.distance).toBe(-1);
      expect(u.points).toBe(0);
    }
    f.harness.dispose();
  });

  it("rotates clue-giver once per participant per round across rounds, never repeats spectra, and computes best guess", async () => {
    const f = await setupOndaMatch(3, { rounds: 2 });
    const state = ondaState(f);
    const round1Givers: string[] = [];
    const round2Givers: string[] = [];
    const seenSpectra = new Set<string>();
    let bestPlayerId = "";
    let bestDistance = 999;

    for (let turn = 0; turn < 6; turn++) {
      expect(state.subPhase).toBe("clue");
      const key = `${state.spectrumLeft}|${state.spectrumRight}`;
      expect(seenSpectra.has(key)).toBe(false);
      seenSpectra.add(key);

      if (turn < 3) {
        expect(state.currentRound).toBe(1);
        round1Givers.push(state.clueGiverSessionId);
      } else {
        expect(state.currentRound).toBe(2);
        round2Givers.push(state.clueGiverSessionId);
      }

      playTurn(f, (guesser, target) => {
        // Give turn 2's first guesser an exact distance-1 hit
        const offset = turn === 2 && guesser === guesserClients(f)[0] ? 1 : 20;
        const val = target + offset <= 100 ? target + offset : target - offset;
        const dist = Math.abs(val - target);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestPlayerId = guesser.sessionId;
        }
        return val;
      });
    }

    expect(new Set(round1Givers).size).toBe(3);
    expect(new Set(round2Givers).size).toBe(3);
    expect(f.harness.room.state.phase).toBe("results");
    expect(state.subPhase).toBe("results");
    expect(state.result.reason).toBe("rounds_completed");
    expect(state.result.entries.length).toBe(3);
    expect(state.result.bestGuess.hasBest).toBe(true);
    expect(state.result.bestGuess.playerSessionId).toBe(bestPlayerId);
    expect(state.result.bestGuess.distance).toBe(1);
    expect(state.result.bestGuess.points).toBe(20);
    expect(vi.getTimerCount()).toBe(0);
    f.harness.dispose();
  });

  it("handles clue-giver half-up rounding in play and reports hasBest=false when no guesses were locked", async () => {
    const f = await setupOndaMatch(3, { rounds: 1, turnSeconds: 30 });
    const state = ondaState(f);
    const giver = clueGiverClient(f);
    const [g1, g2] = guesserClients(f);
    const target = privateOf(f.harness, giver).target as number;

    // g1 at distance 2 (20 pts), g2 at distance 5 (15 pts) -> clue-giver gets Math.round(35/2) = 18
    f.harness.action(giver, "start_guessing");
    f.harness.action(g1, "lock_guess", { value: target >= 2 ? target - 2 : target + 2 });
    f.harness.action(g2, "lock_guess", { value: target >= 5 ? target - 5 : target + 5 });
    expect(state.subPhase).toBe("reveal");
    expect(state.lastReveal.clueGiverPoints).toBe(18);
    expect(f.harness.room.state.players.get(giver.sessionId)?.score).toBe(18);
    f.harness.dispose();

    // Fresh match where all turns time out with 0 locked guesses -> hasBest === false
    const f2 = await setupOndaMatch(3, { rounds: 1, turnSeconds: 30 });
    const state2 = ondaState(f2);
    for (let i = 0; i < 3; i++) {
      f2.harness.action(clueGiverClient(f2), "start_guessing");
      vi.advanceTimersByTime(30_000);
      vi.advanceTimersByTime(8_000);
    }
    expect(state2.subPhase).toBe("results");
    expect(state2.result.bestGuess.hasBest).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    f2.harness.dispose();
  });
});
