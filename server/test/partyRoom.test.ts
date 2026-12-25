import { ServerError } from "@colyseus/core";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStaticClientMiddleware } from "../src/staticFiles.js";
import { TestPartyRoomHarness, createDeterministicRandom } from "./helpers.js";

describe("PartyRoom lobby, validation, and reconnection lifecycle", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("enforces lobby catalog, Spanish name validation, duplicate rejection, and min-player start", async () => {
    const harness = await TestPartyRoomHarness.create();

    const games = Array.from(harness.room.state.games);
    expect(games.map((g) => g.id)).toEqual(["impostor", "el-numero", "la-onda", "veintiuno"]);
    expect(games[0].enabled).toBe(true);
    expect(games[1].enabled).toBe(true);
    expect(games[1].badge).toBe("");
    expect(games[2].enabled).toBe(true);
    expect(games[2].badge).toBe("");
    expect(games[3]).toMatchObject({ name: "21 Mentiroso", enabled: true, minPlayers: 3 });

    // Empty name rejected
    expect(() => harness.join("p0", "   ")).toThrowError(ServerError);

    const p1 = harness.join("p1", "Ana");
    expect(harness.room.state.hostSessionId).toBe("p1");

    // Duplicate name (case-insensitive) rejected in Spanish
    expect(() => harness.join("p2", "  ana  ")).toThrowError(
      /Ya existe un jugador con ese nombre/,
    );

    const p2 = harness.join("p2", "Bruno");

    // Unknown game cannot be selected
    harness.send(p1, "select_game", { gameId: "no-existe" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "UNKNOWN_GAME",
    });
    expect(harness.room.state.selectedGameId).toBe("impostor");

    // Cannot start with only 2 players
    harness.send(p1, "start_game");
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "MIN_PLAYERS_REQUIRED",
    });
    expect(harness.room.state.phase).toBe("lobby");

    // Non-host cannot start
    harness.join("p3", "Carla");
    harness.send(p2, "start_game");
    expect(harness.getLastMessage(p2, "error")).toMatchObject({
      code: "HOST_ONLY",
    });

    // Host starts with 3 connected players -> enters config
    harness.send(p1, "start_game");
    expect(harness.room.state.phase).toBe("config");

    // Start round -> mid-round joins are rejected
    harness.action(p1, "start_round");
    expect(harness.room.state.phase).toBe("round");
    expect(() => harness.join("p4", "Diego")).toThrowError(/ya está en curso/);

    harness.dispose();
  });

  it("keeps seat, name, and score when reconnecting within grace period, and releases seat after expiry", async () => {
    vi.useFakeTimers();

    const harness = await TestPartyRoomHarness.create({
      reconnectionGraceSeconds: 60,
      random: createDeterministicRandom([0.0, 0.0, 0.5]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");

    // Give Bruno points to verify score persistence across disconnect/reconnect
    harness.room.state.players.get("p2")!.score = 35;

    // Bruno drops (e.g., phone locked / page reload)
    harness.drop(p2);
    expect(harness.room.state.players.has("p2")).toBe(true);
    expect(harness.room.state.players.get("p2")?.connected).toBe(false);
    expect(harness.room.state.players.get("p2")?.score).toBe(35);

    // Nobody can steal Bruno's name during grace period
    expect(() => harness.join("p4", "Bruno")).toThrowError(
      /Ya existe un jugador con ese nombre/,
    );

    // 30 seconds pass (within 60s grace period) -> Bruno reconnects
    vi.advanceTimersByTime(30_000);
    harness.reconnect(p2);

    expect(harness.room.state.players.has("p2")).toBe(true);
    expect(harness.room.state.players.get("p2")?.connected).toBe(true);
    expect(harness.room.state.players.get("p2")?.name).toBe("Bruno");
    expect(harness.room.state.players.get("p2")?.score).toBe(35);

    // Now Carla drops and does NOT return within 60 seconds -> seat released!
    harness.drop(p3);
    expect(harness.room.state.players.has("p3")).toBe(true);
    expect(harness.room.state.players.get("p3")?.connected).toBe(false);

    vi.advanceTimersByTime(60_000);
    expect(harness.room.state.players.has("p3")).toBe(false);

    // Name "Carla" is now available again!
    const p3New = harness.join("p3_new", "Carla");
    expect(harness.room.state.players.get(p3New.sessionId)?.name).toBe("Carla");
    expect(harness.room.state.players.get(p3New.sessionId)?.score).toBe(0);

    // Ensure p1 still intact
    expect(harness.room.state.players.get(p1.sessionId)?.name).toBe("Ana");

    harness.dispose();
  });

  it("keeps host during grace period and passes host to the oldest connected player on expiry", async () => {
    vi.useFakeTimers();

    const harness = await TestPartyRoomHarness.create({
      reconnectionGraceSeconds: 60,
    });

    const p1 = harness.join("p1", "Ana"); // joinOrder 1 (host)
    const p2 = harness.join("p2", "Bruno"); // joinOrder 2
    const p3 = harness.join("p3", "Carla"); // joinOrder 3

    expect(harness.room.state.hostSessionId).toBe("p1");

    // Host drops, and Bruno (joinOrder 2) ALSO drops before host grace expires.
    harness.drop(p1);
    expect(harness.room.state.hostSessionId).toBe("p1"); // kept during grace period

    vi.advanceTimersByTime(10_000);
    harness.drop(p2);

    // Host's 60s grace period expires at t=60s -> Bruno is disconnected,
    // so host passes to Carla (the oldest CONNECTED player)!
    vi.advanceTimersByTime(50_000);
    expect(harness.room.state.players.has("p1")).toBe(false);
    expect(harness.room.state.hostSessionId).toBe(p3.sessionId);

    harness.dispose();
  });

  it("finishes active round cleanly if impostor's grace period expires during play", async () => {
    vi.useFakeTimers();

    const harness = await TestPartyRoomHarness.create({
      reconnectionGraceSeconds: 60,
      random: createDeterministicRandom([0.0, 0.0, 0.25]),
    });

    const p1 = harness.join("p1", "Ana");
    const p2 = harness.join("p2", "Bruno");
    const p3 = harness.join("p3", "Carla");

    harness.send(p1, "start_game");
    harness.action(p1, "start_round");
    harness.action(p1, "submit_entry", { text: "A" });
    harness.action(p2, "submit_entry", { text: "B" });
    harness.action(p3, "submit_entry", { text: "C" });

    // With random = 0.0 first, p1 is the impostor
    const p1Priv = harness.getLastMessage(p1, "private_state") as { role: string };
    expect(p1Priv.role).toBe("impostor");

    harness.drop(p1);
    // Still in turns during grace period
    expect(harness.room.state.phase).toBe("round");

    // After 60s grace expires, impostor leaves permanently -> crew wins!
    vi.advanceTimersByTime(60_000);
    expect(harness.room.state.phase).toBe("results");
    expect(harness.room.state.impostor.result.winner).toBe("crew");
    expect(harness.room.state.players.get("p2")?.score).toBe(10);
    expect(harness.room.state.players.get("p3")?.score).toBe(10);

    harness.dispose();
  });
});

describe("staticFiles middleware", () => {
  it("passes /matchmake and /api through, serves SPA fallback, and blocks traversal", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "party-games-static-"));
    try {
      fs.writeFileSync(path.join(tmpDir, "index.html"), "<html>ok</html>");
      const mw = createStaticClientMiddleware(tmpDir);

      // /matchmake passes to next()
      let nextCalled = false;
      mw(
        { method: "GET", url: "/matchmake/create/party" } as IncomingMessage,
        {} as ServerResponse,
        () => {
          nextCalled = true;
        },
      );
      expect(nextCalled).toBe(true);

      // /api passes to next()
      nextCalled = false;
      mw(
        { method: "GET", url: "/api/health" } as IncomingMessage,
        {} as ServerResponse,
        () => {
          nextCalled = true;
        },
      );
      expect(nextCalled).toBe(true);

      // Traversal blocked with 403
      const res403 = { statusCode: 200, end: vi.fn() } as unknown as ServerResponse;
      mw(
        { method: "GET", url: "/../../etc/passwd" } as IncomingMessage,
        res403,
        () => {},
      );
      expect(res403.statusCode).toBe(403);

      // SPA route serves index.html on HEAD
      const headers: Record<string, string> = {};
      const resSpa = {
        statusCode: 0,
        setHeader(k: string, v: string) {
          headers[k] = v;
        },
        end: vi.fn(),
      } as unknown as ServerResponse;
      mw(
        { method: "HEAD", url: "/room/ABCD" } as IncomingMessage,
        resSpa,
        () => {},
      );
      expect(resSpa.statusCode).toBe(200);
      expect(headers["Content-Type"]).toContain("text/html");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
