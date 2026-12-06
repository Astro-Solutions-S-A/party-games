import { describe, expect, it } from "vitest";
import { IMPOSTOR_CATEGORIES } from "../src/games/impostor/categories.js";
import {
  type ImpostorPrivateState,
  selectSecretForImpostor,
} from "../src/games/impostor/ImpostorGame.js";
import {
  assertNoSecretLeak,
  castVotes,
  findImpostorAndCrew,
  requestVoteBy,
  setupImpostorRound,
  submitEntries,
} from "./impostorHelpers.js";

const FOUR_PLAYERS = ["Ana", "Bruno", "Carla", "Diego"] as const;
const THREE_PLAYERS = ["Ana", "Bruno", "Carla"] as const;

describe("Impostor categories", () => {
  it("provides at least 3 Spanish preset categories with >= 20 unique entries each", () => {
    expect(IMPOSTOR_CATEGORIES.length).toBeGreaterThanOrEqual(3);
    for (const category of IMPOSTOR_CATEGORIES) {
      expect(category.id.length).toBeGreaterThan(0);
      expect(category.name.length).toBeGreaterThan(0);
      expect(category.entries.length).toBeGreaterThanOrEqual(20);
      const unique = new Set(category.entries.map((e) => e.trim().toLowerCase()));
      expect(unique.size).toBe(category.entries.length);
    }
  });
});

describe("Impostor secret selection", () => {
  it("never draws a secret submitted by the impostor across all players and random draws", () => {
    const submissions = [
      { authorSessionId: "p1", text: "SecretoP1_A" },
      { authorSessionId: "p1", text: "SecretoP1_B" },
      { authorSessionId: "p2", text: "SecretoP2_A" },
      { authorSessionId: "p3", text: "SecretoP3_A" },
    ];

    for (const impostorId of ["p1", "p2", "p3"]) {
      const impostorTexts = new Set(
        submissions.filter((s) => s.authorSessionId === impostorId).map((s) => s.text),
      );
      for (let i = 0; i < 50; i++) {
        const chosen = selectSecretForImpostor({
          submissions,
          impostorSessionId: impostorId,
          presetCategoryId: "lugares",
          presetMode: "fallback",
          random: () => i / 50,
        });
        expect(impostorTexts.has(chosen)).toBe(false);
        expect(submissions.some((s) => s.authorSessionId !== impostorId && s.text === chosen)).toBe(true);
      }
    }
  });

  it("falls back to preset category when non-impostor pool is empty", () => {
    const chosen = selectSecretForImpostor({
      submissions: [{ authorSessionId: "p1", text: "SoloDelImpostor" }],
      impostorSessionId: "p1",
      presetCategoryId: "comidas",
      presetMode: "fallback",
      random: () => 0,
    });

    const comidas = IMPOSTOR_CATEGORIES.find((c) => c.id === "comidas")!;
    expect(comidas.entries).toContain(chosen);
    expect(chosen).not.toBe("SoloDelImpostor");
  });

  it("includes preset entries in complement mode while still excluding impostor submissions", () => {
    const comidas = IMPOSTOR_CATEGORIES.find((c) => c.id === "comidas")!;
    const impostorWord = comidas.entries[0];
    const seen = new Set<string>();

    for (let i = 0; i < 60; i++) {
      const chosen = selectSecretForImpostor({
        submissions: [
          { authorSessionId: "p1", text: impostorWord },
          { authorSessionId: "p2", text: "EntradaUnicaP2" },
        ],
        impostorSessionId: "p1",
        presetCategoryId: "comidas",
        presetMode: "complement",
        random: () => i / 60,
      });
      expect(chosen).not.toBe(impostorWord);
      seen.add(chosen);
    }

    expect(seen.has("EntradaUnicaP2")).toBe(true);
    expect(seen.size).toBeGreaterThan(2);
  });
});

describe("Impostor secret isolation and end-to-end rules", () => {
  it("never exposes the secret in synchronized state or any message sent to the impostor (including on reconnect)", async () => {
    const entries = ["PALABRA_ANA_991", "PALABRA_BRUNO_992", "PALABRA_CARLA_993", "PALABRA_DIEGO_994"];
    const { harness, clients } = await setupImpostorRound({
      names: FOUR_PLAYERS,
      randomValues: [0.0, 0.0, 0.25, 0.5, 0.75],
      entries,
    });

    expect(harness.room.state.impostor.subPhase).toBe("turns");
    const { impostor, crew, secret } = findImpostorAndCrew(harness, clients);
    expect(crew).toHaveLength(3);
    expect(secret).toMatch(/^PALABRA_/);

    const impostorIdx = clients.indexOf(impostor);
    expect(secret).not.toBe(entries[impostorIdx]);
    assertNoSecretLeak(harness, impostor, secret);

    harness.drop(impostor);
    harness.reconnect(impostor);
    assertNoSecretLeak(harness, impostor, secret);

    // Reconnecting non-impostor receives the secret again
    const beforeCount = crew[0].sentMessages.length;
    harness.drop(crew[0]);
    harness.reconnect(crew[0]);
    const reconnectedMsg = crew[0].sentMessages
      .slice(beforeCount)
      .find((m) => m.type === "private_state")?.payload as ImpostorPrivateState;
    expect(reconnectedMsg).toEqual({ gameId: "impostor", roundNumber: 1, role: "crew", secret });

    // Move to voting & eject impostor -> enters impostor_guess; secret still must not leak
    requestVoteBy(harness, crew);
    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("voting");
    assertNoSecretLeak(harness, impostor, secret);

    castVotes(harness, [
      ...crew.map((c): [typeof c, string] => [c, impostor.sessionId]),
      [impostor, crew[0].sessionId],
    ]);
    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");
    expect(harness.room.state.impostor.lastVoteOutcome.wasImpostor).toBe(true);
    assertNoSecretLeak(harness, impostor, secret);

    harness.send(impostor, "request_private_state");
    assertNoSecretLeak(harness, impostor, secret);

    // Wrong guess transitions to results where secret IS revealed
    harness.action(impostor, "guess_secret", { guess: "NoTengoIdea" });
    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.secret).toBe(secret);
    expect(harness.room.state.impostor.result.winner).toBe("crew");

    harness.dispose();
  });

  it("enforces turn ownership and connected-only majority-to-vote quorum", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: FOUR_PLAYERS,
      randomValues: [0.1, 0.2, 0.3, 0.4],
      entries: ["A", "B", "C", "D"],
    });
    const [p1, p2] = clients;

    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.voteRequestsNeeded).toBe(3);

    const currentId = harness.room.state.impostor.currentTurnSessionId;
    const currentClient = clients.find((c) => c.sessionId === currentId)!;
    const otherClient = clients.find((c) => c.sessionId !== currentId)!;

    harness.action(otherClient, "next_turn");
    expect(harness.getLastMessage(otherClient, "error")).toMatchObject({ code: "NOT_YOUR_TURN" });
    expect(harness.room.state.impostor.currentTurnSessionId).toBe(currentId);

    harness.action(currentClient, "next_turn");
    expect(harness.room.state.impostor.currentTurnSessionId).not.toBe(currentId);

    // 2 of 4 connected players request vote -> NOT enough (need 3)
    const activeTurnId = harness.room.state.impostor.currentTurnSessionId;
    const nonRequesters = clients.filter(
      (c) => c.sessionId !== p1.sessionId && c.sessionId !== p2.sessionId,
    );
    requestVoteBy(harness, [p1, p2]);
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.voteRequestIds.length).toBe(2);

    // Non-requester drops -> connected count drops 4 -> 3, so 2/3 IS majority -> voting starts
    const dropper =
      nonRequesters.find((c) => c.sessionId === activeTurnId) ?? nonRequesters[0];
    harness.drop(dropper);

    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("voting");

    harness.dispose();
  });

  it("handles ties with revote only among tied players, then ejects nobody on a second tie", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: FOUR_PLAYERS,
      randomValues: [0.0, 0.2, 0.4, 0.6],
      entries: ["Uno", "Dos", "Tres", "Cuatro"],
    });
    const [p1, p2, p3, p4] = clients;

    requestVoteBy(harness, [p1, p2, p3]);
    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.voteRound).toBe(1);

    // Self-vote and duplicate vote rejections
    harness.action(p1, "cast_vote", { targetSessionId: "p1" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({ code: "SELF_VOTE_FORBIDDEN" });

    harness.action(p1, "cast_vote", { targetSessionId: "p2" });
    harness.action(p1, "cast_vote", { targetSessionId: "p3" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({ code: "ALREADY_VOTED" });

    // Round 1 tie: p1 & p2 each receive 2 votes
    castVotes(harness, [[p3, "p2"], [p2, "p1"], [p4, "p1"]]);

    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("revote");
    expect(harness.room.state.impostor.voteRound).toBe(2);
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe("tie_revote");
    expect(Array.from(harness.room.state.impostor.voteCandidateIds).sort()).toEqual(["p1", "p2"]);
    expect(harness.room.state.impostor.ejectedPlayerIds.length).toBe(0);

    // Non-tied target rejected during revote
    harness.action(p4, "cast_vote", { targetSessionId: "p3" });
    expect(harness.getLastMessage(p4, "error")).toMatchObject({ code: "INVALID_VOTE_TARGET" });

    // Round 2 tie again -> nobody ejected, returns to turns
    castVotes(harness, [[p1, "p2"], [p3, "p2"], [p2, "p1"], [p4, "p1"]]);
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe("tie_no_ejection");
    expect(harness.room.state.impostor.ejectedPlayerIds.length).toBe(0);

    harness.dispose();
  });

  it("allows caught impostor to steal points with accent-insensitive guess, and persists scoreboard across rounds", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5, 0.5],
      config: {
        pointsNonImpostorWin: 12,
        pointsImpostorWin: 25,
        pointsImpostorSteal: 18,
      },
      entries: ["Estación", "Cafetería", "Biblioteca"],
    });
    const [p1] = clients;

    const { impostor, crew, secret } = findImpostorAndCrew(harness, clients);
    expect(secret).toBe("Cafetería");

    requestVoteBy(harness, crew);
    castVotes(harness, [
      [crew[0], impostor.sessionId],
      [crew[1], impostor.sessionId],
      [impostor, crew[0].sessionId],
    ]);
    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");

    harness.action(impostor, "guess_secret", { guess: "  cafeteria " });
    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("impostor_steal");
    expect(harness.room.state.impostor.result.impostorGuessCorrect).toBe(true);
    expect(harness.room.state.players.get(impostor.sessionId)?.score).toBe(18);
    expect(harness.room.state.players.get(crew[0].sessionId)?.score).toBe(0);

    // Round 2 keeps scoreboard -> impostor wins by ejecting crew down to 1
    harness.send(p1, "new_round");
    expect(harness.room.state.roundNumber).toBe(2);
    submitEntries(harness, clients, ["Montaña", "Océano", "Desierto"]);

    const r2 = findImpostorAndCrew(harness, clients);
    const prevScore = harness.room.state.players.get(r2.impostor.sessionId)!.score;

    requestVoteBy(harness, [r2.impostor, r2.crew[0]]);
    castVotes(harness, [
      [r2.impostor, r2.crew[1].sessionId],
      [r2.crew[0], r2.crew[1].sessionId],
      [r2.crew[1], r2.crew[0].sessionId],
    ]);

    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("impostor");
    expect(harness.room.state.players.get(r2.impostor.sessionId)?.score).toBe(
      prevScore + 25,
    );

    // Return to lobby preserves scoreboard
    harness.send(p1, "return_to_lobby");
    expect(harness.room.state.phase).toBe("lobby");
    expect(harness.room.state.players.get(r2.impostor.sessionId)?.score).toBe(
      prevScore + 25,
    );

    harness.dispose();
  });

  it("awards non-impostor points only to remaining non-ejected crew when impostor fails guess", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: FOUR_PLAYERS,
      randomValues: [0.0, 0.0, 0.2, 0.4, 0.6],
      entries: ["Museo", "Teatro", "Cine", "Circo"],
    });
    const [p1, p2, p3] = clients;

    const { impostor, crew } = findImpostorAndCrew(harness, clients);
    const ejectedCrew = crew[0];
    const survivingCrew = [crew[1], crew[2]];

    // Vote 1: eject an innocent player -> 2 crew remain (> 1), game continues
    requestVoteBy(harness, [p1, p2, p3]);
    castVotes(harness, [
      [impostor, ejectedCrew.sessionId],
      [survivingCrew[0], ejectedCrew.sessionId],
      [survivingCrew[1], ejectedCrew.sessionId],
      [ejectedCrew, impostor.sessionId],
    ]);

    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.lastVoteOutcome.wasImpostor).toBe(false);
    expect(harness.room.state.impostor.ejectedPlayerIds).toContain(ejectedCrew.sessionId);

    // Vote 2: remaining 3 players eject impostor -> impostor skips guess -> surviving crew score 10
    requestVoteBy(harness, survivingCrew);
    expect(harness.room.state.phase).toBe("vote");
    castVotes(harness, [
      [survivingCrew[0], impostor.sessionId],
      [survivingCrew[1], impostor.sessionId],
      [impostor, survivingCrew[0].sessionId],
    ]);

    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");
    harness.action(impostor, "skip_guess");

    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("crew");
    expect(harness.room.state.players.get(survivingCrew[0].sessionId)?.score).toBe(10);
    expect(harness.room.state.players.get(survivingCrew[1].sessionId)?.score).toBe(10);
    expect(harness.room.state.players.get(ejectedCrew.sessionId)?.score).toBe(0);
    expect(harness.room.state.players.get(impostor.sessionId)?.score).toBe(0);

    harness.dispose();
  });

  it("does not stall submission or voting when a non-responsive player disconnects", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: FOUR_PLAYERS,
      randomValues: [0.0, 0.0, 0.25, 0.5],
      entries: ["Playa", "Bosque", "Ciudad"],
    });
    const [p1, p2, p3, p4] = clients;

    expect(harness.room.state.impostor.subPhase).toBe("submission");
    harness.drop(p4);
    expect(harness.room.state.impostor.subPhase).toBe("turns");

    // p4 reconnects during turns and receives their role
    harness.reconnect(p4);
    const p4Priv = harness.getLastMessage(p4, "private_state") as ImpostorPrivateState;
    expect(p4Priv.role).toBe("crew");
    expect(typeof p4Priv.secret).toBe("string");

    // Enter voting; 3 players vote; p4 drops -> vote immediately resolves
    requestVoteBy(harness, [p1, p2, p3]);
    expect(harness.room.state.phase).toBe("vote");
    castVotes(harness, [
      [p1, "p2"],
      [p2, "p1"],
      [p3, "p2"],
    ]);
    expect(harness.room.state.phase).toBe("vote");

    harness.drop(p4);
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe("ejected");
    expect(harness.room.state.impostor.lastVoteOutcome.ejectedSessionId).toBe("p2");

    harness.dispose();
  });
});
