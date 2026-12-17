import { afterEach, describe, expect, it, vi } from "vitest";
import {
  castVotes,
  findImpostorAndCrew,
  requestVoteBy,
  setupImpostorRound,
  submitEntries,
} from "./impostorHelpers.js";
import {
  currentClient,
  numeroState,
  privateOf as numeroPrivateOf,
  setupNumeroPlay,
} from "./numeroHelpers.js";
import { ondaState, playTurn, setupOndaMatch } from "./ondaHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

function assignNumeroRoundNumbers(
  harness: Parameters<typeof numeroPrivateOf>[0],
  clients: Array<Parameters<typeof numeroPrivateOf>[1]>,
  base = 5_000_000,
): Map<string, number> {
  const numbers = new Map<string, number>();
  clients.forEach((client, idx) => {
    const target = numeroPrivateOf(harness, client).targetSessionId as string;
    const value = base + idx * 111_111;
    numbers.set(target, value);
    harness.action(client, "submit_number", { number: value });
  });
  return numbers;
}

describe("Impostor match results standings", () => {
  it("exposes shared tie ranks (1, 1, 3) and separates matchPoints from room totalPoints across 2 matches", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: ["Ana", "Bruno", "Carla"],
      randomValues: [0.01, 0.2, 0.5, 0.8, 0.4, 0.6, 0.1, 0.9],
      entries: ["Playa", "Museo", "Bosque"],
    });

    // Round 1: Crew wins -> 2 crew get +10 (shared rank 1), impostor gets 0 (rank 3).
    const r1 = findImpostorAndCrew(harness, clients);
    requestVoteBy(harness, r1.crew);
    castVotes(harness, [
      [r1.crew[0], r1.impostor.sessionId],
      [r1.crew[1], r1.impostor.sessionId],
      [r1.impostor, r1.crew[0].sessionId],
    ]);
    harness.action(r1.impostor, "guess_secret", { guess: "incorrecto" });

    const r1Entries = Array.from(harness.room.state.impostor.result.entries);
    expect(r1Entries.map((e) => [e.matchPoints, e.totalPoints, e.rank])).toEqual([
      [10, 10, 1],
      [10, 10, 1],
      [0, 0, 3],
    ]);
    expect(r1Entries[2].sessionId).toBe(r1.impostor.sessionId);
    expect(harness.room.state.impostor.result.awardedPoints.get(r1.impostor.sessionId)).toBe(0);

    // Round 2: Start consecutive match; entries clear, then impostor steals (+15).
    harness.send(clients[0], "new_round");
    expect(harness.room.state.impostor.result.entries.length).toBe(0);
    submitEntries(harness, clients, ["Estadio", "Cine", "Teatro"]);

    const r2 = findImpostorAndCrew(harness, clients);
    requestVoteBy(harness, r2.crew);
    castVotes(harness, [
      [r2.crew[0], r2.impostor.sessionId],
      [r2.crew[1], r2.impostor.sessionId],
      [r2.impostor, r2.crew[0].sessionId],
    ]);
    harness.action(r2.impostor, "guess_secret", { guess: r2.secret });

    const r2Entries = Array.from(harness.room.state.impostor.result.entries);
    expect(r2Entries.map((e) => [e.matchPoints, e.rank])).toEqual([
      [15, 1],
      [0, 2],
      [0, 2],
    ]);
    expect(r2Entries[0].sessionId).toBe(r2.impostor.sessionId);
    for (const entry of r2Entries) {
      expect(entry.totalPoints).toBe(harness.room.state.players.get(entry.sessionId)?.score);
    }
    const r2TotalSum = r2Entries.reduce((sum, e) => sum + e.totalPoints, 0);
    expect(r2TotalSum).toBe(20 + 15);
  });
});

describe("El número match results standings", () => {
  it("tracks per-match points across 2 matches and shares ranks for positive and negative ties", async () => {
    const f = await setupNumeroPlay(3, {
      pointsCorrect: 10,
      pointsWrong: 5,
      maxRounds: 1,
    });
    const { harness, clients, numbers } = f;

    // Match 1: first player guesses right (+10), other two guess wrong (-5, -5) -> ranks 1, 2, 2.
    const first = currentClient(f);
    harness.action(first, "guess", { number: numbers.get(first.sessionId) });
    vi.advanceTimersByTime(8_000);

    const second = currentClient(f);
    harness.action(second, "guess", { number: 1_000_000 });
    vi.advanceTimersByTime(8_000);

    const third = currentClient(f);
    harness.action(third, "guess", { number: 1_000_000 });

    const m1 = Array.from(numeroState(f).results);
    expect(m1.map((e) => [e.matchPoints, e.score, e.rank])).toEqual([
      [10, 10, 1],
      [-5, -5, 2],
      [-5, -5, 2],
    ]);
    expect(m1[0].sessionId).toBe(first.sessionId);

    // Match 2: first player guesses wrong (-5 -> total 5), others guess right (+10 -> total 5).
    // All 3 end with room score=5, yet Match 2 ranks by matchPoints: [10, 10, -5] -> ranks 1, 1, 3.
    harness.send(clients[0], "new_round");
    const m2Numbers = assignNumeroRoundNumbers(harness, clients, 6_000_000);
    expect(numeroState(f).subPhase).toBe("playing");

    for (let turn = 0; turn < 3; turn++) {
      const holder = currentClient(f);
      const guessValue =
        holder.sessionId === first.sessionId ? 1_000_000 : m2Numbers.get(holder.sessionId)!;
      harness.action(holder, "guess", { number: guessValue });
      if (numeroState(f).subPhase === "playing") {
        vi.advanceTimersByTime(8_000);
      }
    }

    const m2 = Array.from(numeroState(f).results);
    expect(m2.map((e) => [e.matchPoints, e.score, e.rank])).toEqual([
      [10, 5, 1],
      [10, 5, 1],
      [-5, 5, 3],
    ]);
    expect(m2[2].sessionId).toBe(first.sessionId);
  });
});

describe("La Onda match results standings", () => {
  it("ranks by matchPoints with shared ties (1, 1, 3) and keeps room totalPoints across 2 matches", async () => {
    const f = await setupOndaMatch(3, { rounds: 1 });
    const { harness, clients } = f;

    // Match 1: Only p1 scores (+20 on turns where p1 is guesser -> total 40), clue-givers get 10 each.
    for (let turn = 0; turn < 3; turn++) {
      playTurn(f, (guesser, target) => {
        if (guesser.sessionId === "p1") {
          return target;
        }
        return target >= 50 ? 0 : 100;
      });
    }

    const m1 = Array.from(ondaState(f).result.entries);
    expect(m1.map((e) => [e.sessionId, e.matchPoints, e.totalPoints, e.rank])).toEqual([
      ["p1", 40, 40, 1],
      ["p2", 10, 10, 2],
      ["p3", 10, 10, 2],
    ]);

    // Match 2: p2 and p3 guess at distance 10 (+10 each) -> matchPoints=25 (totalPoints=35),
    // while p1 gets clue-giver average +10 (totalPoints=50).
    // Even though p1 has the highest room totalPoints (50), p1 ranks 3rd by matchPoints!
    harness.send(clients[0], "new_round");
    for (let turn = 0; turn < 3; turn++) {
      playTurn(f, (guesser, target) => {
        if (guesser.sessionId === "p2" || guesser.sessionId === "p3") {
          return target >= 50 ? target - 10 : target + 10;
        }
        return target >= 50 ? 0 : 100;
      });
    }

    const m2 = Array.from(ondaState(f).result.entries);
    expect(m2.map((e) => [e.sessionId, e.matchPoints, e.totalPoints, e.rank])).toEqual([
      ["p2", 25, 35, 1],
      ["p3", 25, 35, 1],
      ["p1", 10, 50, 3],
    ]);
  });
});
