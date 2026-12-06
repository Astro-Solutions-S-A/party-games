import { describe, expect, it } from "vitest";
import { IMPOSTOR_CATEGORIES } from "../src/games/impostor/categories.js";
import {
  type ImpostorPrivateState,
  selectSecretForImpostor,
} from "../src/games/impostor/ImpostorGame.js";
import {
  type FakeClient,
  TestPartyRoomHarness,
  createDeterministicRandom,
} from "./helpers.js";

function findImpostorAndCrew(
  harness: TestPartyRoomHarness,
  clients: FakeClient[],
): { impostor: FakeClient; crew: FakeClient[]; secret: string } {
  let impostor: FakeClient | undefined;
  const crew: FakeClient[] = [];
  let secret = "";

  for (const client of clients) {
    const priv = harness.getLastMessage(client, "private_state") as
      | ImpostorPrivateState
      | undefined;
    if (priv?.role === "impostor") {
      impostor = client;
    } else if (priv?.role === "crew") {
      crew.push(client);
      if (priv.secret) {
        secret = priv.secret;
      }
    }
  }

  if (!impostor) {
    throw new Error("Expected exactly one impostor");
  }
  return { impostor, crew, secret };
}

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
        submissions
          .filter((s) => s.authorSessionId === impostorId)
          .map((s) => s.text),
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
        expect(
          submissions.some(
            (s) => s.authorSessionId !== impostorId && s.text === chosen,
          ),
        ).toBe(true);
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
    const impostorWord = comidas.entries[0]; // e.g., "Pizza"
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
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.0, 0.0, 0.25, 0.5, 0.75]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const p4 = harness.join("p4", "Diego");
    const allClients = [p1, p2, p3, p4];

    harness.send(p1, "start_game");
    expect(harness.room.state.phase).toBe("config");

    harness.action(p1, "start_round");
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("submission");

    // Each player submits a distinct secret marker.
    harness.action(p1, "submit_entry", { text: "PALABRA_ANA_991" });
    harness.action(p2, "submit_entry", { text: "PALABRA_BRUNO_992" });
    harness.action(p3, "submit_entry", { text: "PALABRA_CARLA_993" });
    harness.action(p4, "submit_entry", { text: "PALABRA_DIEGO_994" });

    expect(harness.room.state.impostor.subPhase).toBe("turns");

    const { impostor, crew, secret } = findImpostorAndCrew(harness, allClients);
    expect(crew).toHaveLength(3);
    expect(secret).toMatch(/^PALABRA_/);

    // Impostor's own submission must NOT have been drawn as the secret.
    const impostorSubmissionMap: Record<string, string> = {
      p1: "PALABRA_ANA_991",
      p2: "PALABRA_BRUNO_992",
      p3: "PALABRA_CARLA_993",
      p4: "PALABRA_DIEGO_994",
    };
    expect(secret).not.toBe(impostorSubmissionMap[impostor.sessionId]);

    const assertNoLeakToImpostorOrSharedState = () => {
      const serializedState = JSON.stringify(harness.room.state.toJSON());
      expect(serializedState).not.toContain(secret);
      expect(harness.room.state.impostor.result.secret).toBe("");

      for (const msg of impostor.sentMessages) {
        const serializedMsg = JSON.stringify(msg);
        expect(serializedMsg).not.toContain(secret);
        if (msg.type === "private_state") {
          expect("secret" in (msg.payload as Record<string, unknown>)).toBe(false);
        }
      }
    };

    // Check during turns
    assertNoLeakToImpostorOrSharedState();

    // Check after impostor drops and reconnects during turns
    harness.drop(impostor);
    harness.reconnect(impostor);
    assertNoLeakToImpostorOrSharedState();

    // Also verify a reconnecting non-impostor receives the secret again
    const reconnectingCrew = crew[0];
    const beforeCount = reconnectingCrew.sentMessages.length;
    harness.drop(reconnectingCrew);
    harness.reconnect(reconnectingCrew);
    const reconnectedMsg = reconnectingCrew.sentMessages
      .slice(beforeCount)
      .find((m) => m.type === "private_state")?.payload as ImpostorPrivateState;
    expect(reconnectedMsg).toEqual({
      gameId: "impostor",
      roundNumber: 1,
      role: "crew",
      secret,
    });

    // Move to voting (3 out of 4 connected players press Votar)
    harness.action(crew[0], "request_vote");
    harness.action(crew[1], "request_vote");
    harness.action(crew[2], "request_vote");
    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("voting");
    assertNoLeakToImpostorOrSharedState();

    // Vote out the impostor -> enters impostor_guess phase; secret STILL must not leak!
    for (const c of crew) {
      harness.action(c, "cast_vote", { targetSessionId: impostor.sessionId });
    }
    harness.action(impostor, "cast_vote", { targetSessionId: crew[0].sessionId });

    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");
    expect(harness.room.state.impostor.lastVoteOutcome.wasImpostor).toBe(true);
    assertNoLeakToImpostorOrSharedState();

    // Even if impostor requests private state during impostor_guess, still no secret!
    harness.send(impostor, "request_private_state");
    assertNoLeakToImpostorOrSharedState();

    // Once impostor guesses wrong and round reaches results, secret IS revealed.
    harness.action(impostor, "guess_secret", { guess: "NoTengoIdea" });
    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.secret).toBe(secret);
    expect(harness.room.state.impostor.result.winner).toBe("crew");

    harness.dispose();
  });

  it("enforces turn ownership and connected-only majority-to-vote quorum", async () => {
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.1, 0.2, 0.3, 0.4]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const p4 = harness.join("p4", "Diego");
    const all = [p1, p2, p3, p4];

    harness.send(p1, "start_game");
    harness.action(p1, "start_round");
    harness.action(p1, "submit_entry", { text: "A" });
    harness.action(p2, "submit_entry", { text: "B" });
    harness.action(p3, "submit_entry", { text: "C" });
    harness.action(p4, "submit_entry", { text: "D" });

    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.voteRequestsNeeded).toBe(3); // floor(4/2)+1 = 3

    // Non-current player cannot advance turn
    const currentId = harness.room.state.impostor.currentTurnSessionId;
    const currentClient = all.find((c) => c.sessionId === currentId)!;
    const otherClient = all.find((c) => c.sessionId !== currentId)!;

    harness.action(otherClient, "next_turn");
    expect(harness.getLastMessage(otherClient, "error")).toMatchObject({
      code: "NOT_YOUR_TURN",
    });
    expect(harness.room.state.impostor.currentTurnSessionId).toBe(currentId);

    // Current player advances turn
    harness.action(currentClient, "next_turn");
    expect(harness.room.state.impostor.currentTurnSessionId).not.toBe(currentId);

    // 2 of 4 connected players request vote -> NOT enough (need 3)
    const activeTurnId = harness.room.state.impostor.currentTurnSessionId;
    const nonRequesters = all.filter((c) => c.sessionId !== p1.sessionId && c.sessionId !== p2.sessionId);
    harness.action(p1, "request_vote");
    harness.action(p2, "request_vote");
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.voteRequestIds.length).toBe(2);

    // If the player currently in turn drops, turn advances AND if they weren't a requester,
    // connected count drops from 4 -> 3 so 2/3 IS now majority -> voting starts!
    const dropper = nonRequesters.find((c) => c.sessionId === activeTurnId) ?? nonRequesters[0];
    harness.drop(dropper);

    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("voting");

    harness.dispose();
  });

  it("handles ties with revote only among tied players, then ejects nobody on a second tie", async () => {
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.0, 0.2, 0.4, 0.6]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const p4 = harness.join("p4", "Diego");

    harness.send(p1, "start_game");
    harness.action(p1, "start_round");
    harness.action(p1, "submit_entry", { text: "Uno" });
    harness.action(p2, "submit_entry", { text: "Dos" });
    harness.action(p3, "submit_entry", { text: "Tres" });
    harness.action(p4, "submit_entry", { text: "Cuatro" });

    // Start voting (3 of 4)
    harness.action(p1, "request_vote");
    harness.action(p2, "request_vote");
    harness.action(p3, "request_vote");
    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.voteRound).toBe(1);

    // Self-vote is forbidden
    harness.action(p1, "cast_vote", { targetSessionId: "p1" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "SELF_VOTE_FORBIDDEN",
    });

    // Round 1 votes: p1 & p2 tied with 2 votes each (p1->p2, p3->p2, p2->p1, p4->p1)
    harness.action(p1, "cast_vote", { targetSessionId: "p2" });
    // Duplicate vote is forbidden
    harness.action(p1, "cast_vote", { targetSessionId: "p3" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "ALREADY_VOTED",
    });

    harness.action(p3, "cast_vote", { targetSessionId: "p2" });
    harness.action(p2, "cast_vote", { targetSessionId: "p1" });
    harness.action(p4, "cast_vote", { targetSessionId: "p1" });

    // Tie -> revote ONLY among p1 and p2
    expect(harness.room.state.phase).toBe("vote");
    expect(harness.room.state.impostor.subPhase).toBe("revote");
    expect(harness.room.state.impostor.voteRound).toBe(2);
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe("tie_revote");
    expect(Array.from(harness.room.state.impostor.voteCandidateIds).sort()).toEqual([
      "p1",
      "p2",
    ]);
    expect(harness.room.state.impostor.ejectedPlayerIds.length).toBe(0);

    // Voting for a non-tied player (p3) during revote is rejected
    harness.action(p4, "cast_vote", { targetSessionId: "p3" });
    expect(harness.getLastMessage(p4, "error")).toMatchObject({
      code: "INVALID_VOTE_TARGET",
    });

    // Round 2 votes: tie again (p1->p2, p3->p2, p2->p1, p4->p1)
    harness.action(p1, "cast_vote", { targetSessionId: "p2" });
    harness.action(p3, "cast_vote", { targetSessionId: "p2" });
    harness.action(p2, "cast_vote", { targetSessionId: "p1" });
    harness.action(p4, "cast_vote", { targetSessionId: "p1" });

    // Second tie -> nobody ejected, game continues in turns!
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe(
      "tie_no_ejection",
    );
    expect(harness.room.state.impostor.ejectedPlayerIds.length).toBe(0);

    harness.dispose();
  });

  it("allows caught impostor to steal points with accent-insensitive guess, and persists scoreboard across rounds", async () => {
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.0, 0.0, 0.5, 0.5]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const all = [p1, p2, p3];

    harness.send(p1, "start_game");
    harness.action(p1, "update_config", {
      pointsNonImpostorWin: 12,
      pointsImpostorWin: 25,
      pointsImpostorSteal: 18,
    });
    harness.action(p1, "start_round");

    harness.action(p1, "submit_entry", { text: "Estación" });
    harness.action(p2, "submit_entry", { text: "Cafetería" });
    harness.action(p3, "submit_entry", { text: "Cafetería" });

    const { impostor, crew, secret } = findImpostorAndCrew(harness, all);
    expect(secret).toBe("Cafetería");

    // Start vote & eject impostor
    harness.action(crew[0], "request_vote");
    harness.action(crew[1], "request_vote");
    harness.action(crew[0], "cast_vote", { targetSessionId: impostor.sessionId });
    harness.action(crew[1], "cast_vote", { targetSessionId: impostor.sessionId });
    harness.action(impostor, "cast_vote", { targetSessionId: crew[0].sessionId });

    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");

    // Impostor guesses without accent & lowercase -> steals 18 points!
    harness.action(impostor, "guess_secret", { guess: "  cafeteria " });

    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("impostor_steal");
    expect(harness.room.state.impostor.result.impostorGuessCorrect).toBe(true);
    expect(harness.room.state.players.get(impostor.sessionId)?.score).toBe(18);
    expect(harness.room.state.players.get(crew[0].sessionId)?.score).toBe(0);

    // Round 2: new_round keeps scoreboard and plays again -> impostor wins by ejecting crew down to 1
    harness.send(p1, "new_round");
    expect(harness.room.state.roundNumber).toBe(2);
    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("submission");

    harness.action(p1, "submit_entry", { text: "Montaña" });
    harness.action(p2, "submit_entry", { text: "Océano" });
    harness.action(p3, "submit_entry", { text: "Desierto" });

    const r2 = findImpostorAndCrew(harness, all);
    const prevImpostorScore = harness.room.state.players.get(r2.impostor.sessionId)!.score;

    // Eject an innocent player -> only 1 non-impostor left -> impostor wins 25 pts!
    harness.action(r2.impostor, "request_vote");
    harness.action(r2.crew[0], "request_vote");
    harness.action(r2.impostor, "cast_vote", { targetSessionId: r2.crew[1].sessionId });
    harness.action(r2.crew[0], "cast_vote", { targetSessionId: r2.crew[1].sessionId });
    harness.action(r2.crew[1], "cast_vote", { targetSessionId: r2.crew[0].sessionId });

    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("impostor");
    expect(harness.room.state.players.get(r2.impostor.sessionId)?.score).toBe(
      prevImpostorScore + 25,
    );

    // Return to lobby preserves scoreboard!
    harness.send(p1, "return_to_lobby");
    expect(harness.room.state.phase).toBe("lobby");
    expect(harness.room.state.players.get(r2.impostor.sessionId)?.score).toBe(
      prevImpostorScore + 25,
    );

    harness.dispose();
  });

  it("awards non-impostor points only to remaining non-ejected crew when impostor fails guess", async () => {
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.0, 0.0, 0.2, 0.4, 0.6]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const p4 = harness.join("p4", "Diego");
    const all = [p1, p2, p3, p4];

    harness.send(p1, "start_game");
    harness.action(p1, "start_round");
    harness.action(p1, "submit_entry", { text: "Museo" });
    harness.action(p2, "submit_entry", { text: "Teatro" });
    harness.action(p3, "submit_entry", { text: "Cine" });
    harness.action(p4, "submit_entry", { text: "Circo" });

    const { impostor, crew } = findImpostorAndCrew(harness, all);
    const ejectedCrew = crew[0];
    const survivingCrew = [crew[1], crew[2]];

    // Vote 1: eject an innocent player (ejectedCrew) -> 2 crew remain (> 1), game continues!
    harness.action(p1, "request_vote");
    harness.action(p2, "request_vote");
    harness.action(p3, "request_vote");

    harness.action(impostor, "cast_vote", { targetSessionId: ejectedCrew.sessionId });
    harness.action(survivingCrew[0], "cast_vote", { targetSessionId: ejectedCrew.sessionId });
    harness.action(survivingCrew[1], "cast_vote", { targetSessionId: ejectedCrew.sessionId });
    harness.action(ejectedCrew, "cast_vote", { targetSessionId: impostor.sessionId });

    expect(harness.room.state.phase).toBe("round");
    expect(harness.room.state.impostor.subPhase).toBe("turns");
    expect(harness.room.state.impostor.lastVoteOutcome.wasImpostor).toBe(false);
    expect(harness.room.state.impostor.ejectedPlayerIds).toContain(ejectedCrew.sessionId);

    // Vote 2: remaining 3 players (2 surviving crew + impostor) eject impostor
    harness.action(survivingCrew[0], "request_vote");
    harness.action(survivingCrew[1], "request_vote");
    expect(harness.room.state.phase).toBe("vote");

    harness.action(survivingCrew[0], "cast_vote", { targetSessionId: impostor.sessionId });
    harness.action(survivingCrew[1], "cast_vote", { targetSessionId: impostor.sessionId });
    harness.action(impostor, "cast_vote", { targetSessionId: survivingCrew[0].sessionId });

    expect(harness.room.state.impostor.subPhase).toBe("impostor_guess");
    harness.action(impostor, "skip_guess");

    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("crew");

    // Surviving non-impostors earn 10 points; ejected non-impostor and impostor earn 0.
    expect(harness.room.state.players.get(survivingCrew[0].sessionId)?.score).toBe(10);
    expect(harness.room.state.players.get(survivingCrew[1].sessionId)?.score).toBe(10);
    expect(harness.room.state.players.get(ejectedCrew.sessionId)?.score).toBe(0);
    expect(harness.room.state.players.get(impostor.sessionId)?.score).toBe(0);

    harness.dispose();
  });

  it("does not stall submission or voting when a non-responsive player disconnects", async () => {
    const harness = await TestPartyRoomHarness.create({
      random: createDeterministicRandom([0.0, 0.0, 0.25, 0.5]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");
    const p4 = harness.join("p4", "Diego");

    harness.send(p1, "start_game");
    harness.action(p1, "start_round");

    // 3 of 4 submit, 4th drops before submitting -> turns start without stalling
    harness.action(p1, "submit_entry", { text: "Playa" });
    harness.action(p2, "submit_entry", { text: "Bosque" });
    harness.action(p3, "submit_entry", { text: "Ciudad" });
    expect(harness.room.state.impostor.subPhase).toBe("submission");

    harness.drop(p4);
    expect(harness.room.state.impostor.subPhase).toBe("turns");

    // p4 reconnects during turns and receives their role
    harness.reconnect(p4);
    const p4Priv = harness.getLastMessage(p4, "private_state") as ImpostorPrivateState;
    expect(p4Priv.role).toBe("crew");
    expect(typeof p4Priv.secret).toBe("string");

    // Enter voting
    harness.action(p1, "request_vote");
    harness.action(p2, "request_vote");
    harness.action(p3, "request_vote");
    expect(harness.room.state.phase).toBe("vote");

    // 3 players vote; p4 hasn't voted and drops -> vote immediately resolves!
    harness.action(p1, "cast_vote", { targetSessionId: "p2" });
    harness.action(p2, "cast_vote", { targetSessionId: "p1" });
    harness.action(p3, "cast_vote", { targetSessionId: "p2" });
    expect(harness.room.state.phase).toBe("vote");

    harness.drop(p4);
    // p2 had 2 votes vs p1's 1 vote -> p2 ejected (not impostor since p1 is impostor)
    expect(harness.room.state.impostor.lastVoteOutcome.outcomeType).toBe("ejected");
    expect(harness.room.state.impostor.lastVoteOutcome.ejectedSessionId).toBe("p2");

    harness.dispose();
  });
});
