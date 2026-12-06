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
