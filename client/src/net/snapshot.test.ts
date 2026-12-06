import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveGameRoute } from "./gameRoute.ts";
import { extractRoomSnapshot, extractSyncedSnapshot } from "./snapshot.ts";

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
