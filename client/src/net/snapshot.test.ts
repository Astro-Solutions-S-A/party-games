import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveGameRoute } from "./gameRoute.ts";
import { extractRoomSnapshot, extractSyncedSnapshot } from "./snapshot.ts";
import { parseVeintiunoPrivateState } from "./veintiunoPrivate.ts";

const full = (selectedGameId: string, phase = "config") => ({
  roomCode: "ABCD",
  phase,
  hostSessionId: "h",
  selectedGameId,
  roundNumber: 0,
});

test("fully decoded state yields a synced snapshot", () => {
  const snap = extractSyncedSnapshot(full("el-numero"));
  assert.ok(snap);
  assert.equal(snap.selectedGameId, "el-numero");
  assert.equal(resolveGameRoute(snap), "el-numero");
});

test("partially decoded state is not published", () => {
  assert.equal(extractSyncedSnapshot(undefined), null);
  assert.equal(extractSyncedSnapshot({}), null);
  assert.equal(extractSyncedSnapshot({ ...full(""), selectedGameId: undefined }), null);
  assert.equal(extractSyncedSnapshot({ ...full("el-numero"), phase: undefined }), null);
});

test("missing selectedGameId is never defaulted to a game", () => {
  const snap = extractRoomSnapshot({ ...full(""), selectedGameId: undefined });
  assert.equal(snap.selectedGameId, "");
  assert.equal(snap.synced, false);
});

test("non-lobby phase with undecoded selectedGameId routes to syncing, not fallback", () => {
  const partial = extractRoomSnapshot({ ...full(""), selectedGameId: "" });
  assert.equal(resolveGameRoute(partial), "syncing");
});

test("value arriving later routes to the game, never to the fallback", () => {
  const routes = [
    { ...full(""), selectedGameId: undefined },
    { roomCode: "ABCD", phase: "config" },
    full("la-onda"),
  ].map((state) => resolveGameRoute(extractRoomSnapshot(state)));
  assert.deepEqual(routes, ["syncing", "syncing", "la-onda"]);
  assert.ok(!routes.slice(0, 2).includes("unavailable"));
});

test("fallback only for a decoded, unknown game id", () => {
  assert.equal(resolveGameRoute(extractRoomSnapshot(full("mystery"))), "unavailable");
  assert.equal(resolveGameRoute(extractRoomSnapshot(full("impostor"))), "impostor");
  assert.equal(resolveGameRoute(extractRoomSnapshot(full("", "lobby"))), "lobby");
});

test("extracts ranked result entries for impostor, numero, and onda", () => {
  const snap = extractRoomSnapshot({
    ...full("impostor", "results"),
    impostor: {
      subPhase: "results",
      result: {
        winner: "crew",
        entries: [
          { sessionId: "a", name: "Ana", matchPoints: 10, totalPoints: 20, rank: 1 },
          { sessionId: "b", name: "Bruno", matchPoints: 10, totalPoints: 15, rank: 1 },
          { sessionId: "c", name: "Carla", matchPoints: 0, totalPoints: 5, rank: 3 },
        ],
      },
    },
    numero: {
      subPhase: "results",
      endReason: "last_chance",
      config: { lastChance: false },
      results: [
        {
          sessionId: "a",
          name: "Ana",
          number: 42,
          assignerSessionId: "b",
          assignerName: "Bruno",
          attempts: 1,
          guessed: true,
          score: 30,
          matchPoints: 10,
          rank: 1,
          basePoints: 10,
          bonusPoints: 8,
          penaltyPoints: 8,
          roundGuessed: 1,
        },
      ],
    },
    onda: {
      subPhase: "results",
      result: {
        reason: "rounds_completed",
        entries: [
          { sessionId: "a", name: "Ana", totalPoints: 12, matchPoints: 7, rank: 1 },
          { sessionId: "b", name: "Bruno", totalPoints: 10, matchPoints: 7, rank: 1 },
        ],
      },
    },
  });

  assert.deepEqual(snap.impostor.result.entries.map((e) => e.rank), [1, 1, 3]);
  assert.equal(snap.impostor.result.entries[0].totalPoints, 20);
  assert.equal(snap.numero.results[0].matchPoints, 10);
  assert.equal(snap.numero.results[0].rank, 1);
  assert.equal(snap.numero.endReason, "last_chance");
  assert.equal(snap.numero.config.lastChance, false);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => {
      const e = snap.numero.results[0];
      return [e.basePoints, e.bonusPoints, e.penaltyPoints, e.roundGuessed][i];
    }),
    [10, 8, 8, 1],
  );
  assert.deepEqual(snap.onda.result.entries.map((e) => e.rank), [1, 1]);
});

test("veintiuno routes to its own game", () => {
  assert.equal(resolveGameRoute(extractRoomSnapshot(full("veintiuno"))), "veintiuno");
});

test("veintiuno state falls back to defaults on missing or garbage input", () => {
  for (const veintiuno of [undefined, "nope", { config: 4, hands: 7, lastReveal: null }]) {
    const state = extractRoomSnapshot({ ...full("veintiuno"), veintiuno }).veintiuno;
    assert.equal(state.subPhase, "idle");
    assert.deepEqual(state.config, { rounds: 3, drawSeconds: 30, voteSeconds: 15 });
    assert.deepEqual(state.hands, []);
    assert.equal(state.lastReveal.sessionId, "");
    assert.equal(state.lastReveal.hiddenCard, null);
    assert.deepEqual(state.result, { reason: "", entries: [] });
  }
});

test("veintiuno hands, reveal and ranked results are extracted", () => {
  const { veintiuno } = extractRoomSnapshot({
    ...full("veintiuno", "results"),
    veintiuno: {
      subPhase: "reveal",
      hands: [
        {
          sessionId: "a",
          name: "Ana",
          cards: [{ rank: "10", suit: "hearts" }, { rank: "Z", suit: "hearts" }, {}],
          visibleSum: 10,
          stood: true,
        },
      ],
      lastReveal: {
        sessionId: "a",
        name: "Ana",
        kind: "public_over",
        hiddenRank: "K",
        hiddenSuit: "spades",
        total: 22,
        isOver: true,
        votes: [{ sessionId: "b", name: "Bruno", saidOver: true, correct: true, points: 2 }],
      },
      result: {
        reason: "rounds_completed",
        entries: [
          { sessionId: "a", name: "Ana", totalPoints: 30, matchPoints: 22, rank: 1 },
          { sessionId: "b", name: "Bruno", totalPoints: 4, matchPoints: -3, rank: 2 },
        ],
      },
    },
  });

  assert.deepEqual(veintiuno.hands[0].cards, [{ rank: "10", suit: "hearts" }]);
  assert.equal(veintiuno.hands[0].stood, true);
  assert.equal(veintiuno.hands[0].resolved, false);
  assert.equal(veintiuno.lastReveal.kind, "public_over");
  assert.deepEqual(veintiuno.lastReveal.hiddenCard, { rank: "K", suit: "spades" });
  assert.equal(veintiuno.lastReveal.votes[0].points, 2);
  assert.deepEqual(veintiuno.result.entries.map((e) => [e.matchPoints, e.rank]), [
    [22, 1],
    [-3, 2],
  ]);
});

test("veintiuno private state is parsed and sanitized", () => {
  assert.equal(parseVeintiunoPrivateState(null), null);
  assert.equal(parseVeintiunoPrivateState({ gameId: "la-onda" }), null);
  assert.deepEqual(
    parseVeintiunoPrivateState({
      gameId: "veintiuno",
      subPhase: "voting",
      hiddenCard: { rank: "A", suit: "clubs" },
      total: 23,
      isOver: true,
      myVote: "not_over",
    }),
    {
      gameId: "veintiuno",
      subPhase: "voting",
      spectator: false,
      hiddenCard: { rank: "A", suit: "clubs" },
      total: 23,
      isOver: true,
      myVote: "not_over",
    },
  );
  assert.deepEqual(
    parseVeintiunoPrivateState({
      gameId: "veintiuno",
      hiddenCard: { rank: 1 },
      total: "21",
      isOver: "yes",
      myVote: "maybe",
    }),
    {
      gameId: "veintiuno",
      subPhase: "idle",
      spectator: false,
      hiddenCard: null,
      total: null,
      isOver: false,
      myVote: null,
    },
  );
});
