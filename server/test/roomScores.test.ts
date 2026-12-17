import { afterEach, describe, expect, it, vi } from "vitest";
import { SCORES_RESET_NOTICE } from "../src/rooms/partyMessageHandlers.js";
import { type FakeClient, TestPartyRoomHarness, createDeterministicRandom } from "./helpers.js";
import { castVotes, findImpostorAndCrew, requestVoteBy, submitEntries } from "./impostorHelpers.js";
import { BASE_CONFIG, privateOf as numeroPrivateOf } from "./numeroHelpers.js";
import { privateOf as ondaPrivateOf } from "./ondaHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

async function setupRoom(count = 3, grace = 60) {
  const harness = await TestPartyRoomHarness.create({
    random: createDeterministicRandom([0.11, 0.73, 0.37, 0.52, 0.89, 0.24, 0.61, 0.05]),
    reconnectionGraceSeconds: grace,
  });
  const clients = Array.from({ length: count }, (_, i) => harness.join(`p${i + 1}`, `Jugador${i + 1}`));
  return { harness, clients };
}

function scores(harness: TestPartyRoomHarness): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of harness.room.state.players.values()) out[p.sessionId] = p.score;
  return out;
}

function setScores(harness: TestPartyRoomHarness, values: number[]): void {
  values.forEach((v, i) => {
    harness.room.state.players.get(`p${i + 1}`)!.score = v;
  });
}

describe("reset_scores", () => {
  it("lets the host zero every score in the lobby and broadcasts a notice to everyone", async () => {
    const { harness, clients } = await setupRoom();
    setScores(harness, [30, 5, 12]);
    harness.send(clients[0], "reset_scores");
    expect(scores(harness)).toEqual({ p1: 0, p2: 0, p3: 0 });
    for (const client of clients) {
      expect(harness.getLastMessage(client, "notice")).toEqual({
        code: "SCORES_RESET",
        message: SCORES_RESET_NOTICE,
      });
    }
    expect(SCORES_RESET_NOTICE).toBe("El anfitrión reinició los puntajes");
    harness.dispose();
  });

  it("rejects non-host players without changing scores or broadcasting", async () => {
    const { harness, clients } = await setupRoom();
    setScores(harness, [30, 5, 12]);
    harness.send(clients[1], "reset_scores");
    expect(scores(harness)).toEqual({ p1: 30, p2: 5, p3: 12 });
    expect(harness.getLastMessage(clients[1], "error")).toMatchObject({ code: "HOST_ONLY" });
    expect(harness.getMessages(clients[0], "notice")).toEqual([]);
    harness.dispose();
  });

  it("is rejected outside the lobby with a Spanish error", async () => {
    const { harness, clients } = await setupRoom();
    setScores(harness, [30, 5, 12]);
    harness.send(clients[0], "start_game");
    expect(harness.room.state.phase).toBe("config");
    harness.send(clients[0], "reset_scores");
    expect(scores(harness)).toEqual({ p1: 30, p2: 5, p3: 12 });
    expect(harness.getLastMessage(clients[0], "error")).toEqual({
      code: "INVALID_PHASE",
      message: "Solo puedes reiniciar los puntajes en la sala de espera.",
    });
    expect(harness.getMessages(clients[0], "notice")).toEqual([]);
    harness.dispose();
  });

  it("also resets players whose seat is in grace (disconnected)", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupRoom();
    setScores(harness, [30, 5, 12]);
    harness.drop(clients[2]);
    harness.send(clients[0], "reset_scores");
    expect(harness.room.state.players.get("p3")!.connected).toBe(false);
    expect(scores(harness)).toEqual({ p1: 0, p2: 0, p3: 0 });
    harness.reconnect(clients[2]);
    expect(harness.room.state.players.get("p3")!.score).toBe(0);
    harness.dispose();
  });
});

function playImpostorMatch(harness: TestPartyRoomHarness, clients: FakeClient[]): void {
  harness.send(clients[0], "select_game", { gameId: "impostor" });
  harness.send(clients[0], "start_game");
  harness.action(clients[0], "start_round");
  submitEntries(harness, clients, ["Playa", "Museo", "Bosque"]);
  const roles = findImpostorAndCrew(harness, clients);
  requestVoteBy(harness, roles.crew);
  castVotes(harness, [
    [roles.crew[0], roles.impostor.sessionId],
    [roles.crew[1], roles.impostor.sessionId],
    [roles.impostor, roles.crew[0].sessionId],
  ]);
  harness.action(roles.impostor, "guess_secret", { guess: "incorrecto" });
  expect(harness.room.state.phase).toBe("results");
}

function playNumeroTurn(harness: TestPartyRoomHarness, clients: FakeClient[]): void {
  harness.send(clients[0], "select_game", { gameId: "el-numero" });
  harness.send(clients[0], "start_game");
  harness.action(clients[0], "update_config", BASE_CONFIG);
  harness.action(clients[0], "start_round");
  const numbers = new Map<string, number>();
  clients.forEach((client, idx) => {
    const target = numeroPrivateOf(harness, client).targetSessionId as string;
    numbers.set(target, 5_000_000 + idx * 111_111);
  });
  clients.forEach((client) => {
    const target = numeroPrivateOf(harness, client).targetSessionId as string;
    harness.action(client, "submit_number", { number: numbers.get(target) });
  });
  const current = clients.find(
    (c) => c.sessionId === harness.room.state.numero.currentTurnSessionId,
  )!;
  harness.action(current, "guess", { number: numbers.get(current.sessionId) });
  vi.advanceTimersByTime(8_000);
}

function playOndaTurn(harness: TestPartyRoomHarness, clients: FakeClient[]): void {
  harness.send(clients[0], "select_game", { gameId: "la-onda" });
  harness.send(clients[0], "start_game");
  harness.action(clients[0], "start_round");
  const onda = harness.room.state.onda;
  const giver = clients.find((c) => c.sessionId === onda.clueGiverSessionId)!;
  const target = ondaPrivateOf(harness, giver).target as number;
  harness.action(giver, "start_guessing");
  for (const guesser of clients.filter((c) => c !== giver)) {
    // distance 2 -> 20 points each; giver gets the rounded average (20)
    harness.action(guesser, "lock_guess", { value: target >= 2 ? target - 2 : target + 2 });
  }
  vi.advanceTimersByTime(8_000);
}

describe("room scores persist across game switches", () => {
  it("accumulates points across Impostor, El número and La Onda in one room", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const { harness, clients } = await setupRoom();

    playImpostorMatch(harness, clients);
    const afterImpostor = scores(harness);
    expect(Object.values(afterImpostor).reduce((a, b) => a + b, 0)).toBe(20);

    harness.send(clients[0], "return_to_lobby");
    expect(harness.room.state.phase).toBe("lobby");
    expect(scores(harness)).toEqual(afterImpostor);

    // Selecting another game never changes scores.
    harness.send(clients[0], "select_game", { gameId: "el-numero" });
    expect(scores(harness)).toEqual(afterImpostor);

    playNumeroTurn(harness, clients);
    const afterNumero = scores(harness);
    const numeroDelta = Object.fromEntries(
      Object.keys(afterNumero).map((id) => [id, afterNumero[id] - afterImpostor[id]]),
    );
    expect(Object.values(numeroDelta).some((d) => d !== 0)).toBe(true);

    harness.send(clients[0], "return_to_lobby");
    expect(scores(harness)).toEqual(afterNumero);
    harness.send(clients[0], "select_game", { gameId: "la-onda" });
    expect(scores(harness)).toEqual(afterNumero);

    playOndaTurn(harness, clients);
    const afterOnda = scores(harness);
    const ondaDelta = Object.fromEntries(
      Object.keys(afterOnda).map((id) => [id, afterOnda[id] - afterNumero[id]]),
    );
    expect(Object.values(ondaDelta).sort()).toEqual([20, 20, 20]);

    for (const id of Object.keys(afterOnda)) {
      expect(afterOnda[id]).toBe(afterImpostor[id] + numeroDelta[id] + ondaDelta[id]);
    }

    harness.send(clients[0], "return_to_lobby");
    expect(scores(harness)).toEqual(afterOnda);
    harness.dispose();
  });

  it("restarts at 0 when a player whose seat was released (>60 s) rejoins (documented behavior)", async () => {
    vi.useFakeTimers();
    const { harness, clients } = await setupRoom();
    setScores(harness, [30, 5, 12]);
    harness.drop(clients[2]);
    vi.advanceTimersByTime(60_000);
    expect(harness.room.state.players.has("p3")).toBe(false);
    harness.join("p3b", "Jugador3");
    expect(harness.room.state.players.get("p3b")!.score).toBe(0);
    expect(harness.room.state.players.get("p1")!.score).toBe(30);
    harness.dispose();
  });
});
