import { vi } from "vitest";
import type { PartyRoomState } from "../src/state/PartyRoomState.js";
import { type FakeClient, TestPartyRoomHarness, createDeterministicRandom } from "./helpers.js";

export interface NumeroFixture {
  harness: TestPartyRoomHarness;
  clients: FakeClient[];
  /** Number each player (owner) was assigned; distinctive 7-digit values. */
  numbers: Map<string, number>;
}

export const BASE_CONFIG = {
  themeId: "personalizado",
  customLabel: "Prueba",
  minNumber: 1_000_000,
  maxNumber: 9_999_999,
  step: 1,
};

export function numeroState(fixture: Pick<NumeroFixture, "harness">) {
  return (fixture.harness.room.state as PartyRoomState).numero;
}

export async function setupNumeroLobby(
  count: number,
  config: Record<string, unknown> = {},
  randomValues: number[] = [0.13, 0.71, 0.42, 0.88, 0.27, 0.55, 0.91, 0.06],
  applyBase = true,
): Promise<Omit<NumeroFixture, "numbers">> {
  const harness = await TestPartyRoomHarness.create({
    random: createDeterministicRandom(randomValues),
  });
  const clients = Array.from({ length: count }, (_, i) => harness.join(`p${i + 1}`, `Jugador${i + 1}`));
  harness.send(clients[0], "select_game", { gameId: "el-numero" });
  harness.send(clients[0], "start_game");
  harness.action(clients[0], "update_config", applyBase ? { ...BASE_CONFIG, ...config } : config);
  return { harness, clients };
}

export function privateOf(
  harness: TestPartyRoomHarness,
  client: FakeClient,
): Record<string, any> {
  return harness.getLastMessage(client, "private_state") as Record<string, any>;
}

export function lastError(harness: TestPartyRoomHarness, client: FakeClient) {
  return harness.getLastMessage(client, "error") as { code: string; message: string } | undefined;
}

/** Starts the assignment phase and submits a distinct number for every target (except `skip`). */
export async function setupNumeroPlay(
  count: number,
  config: Record<string, unknown> = {},
  skip: readonly string[] = [],
  extra: { baseNumber?: number } = {},
): Promise<NumeroFixture> {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const base = await setupNumeroLobby(count, config);
  const { harness, clients } = base;
  harness.action(clients[0], "start_round");
  const numbers = new Map<string, number>();
  clients.forEach((client, idx) => {
    const target = privateOf(harness, client).targetSessionId as string;
    numbers.set(target, (extra.baseNumber ?? 5_000_000) + idx * 111_111);
  });
  clients.forEach((client) => {
    if (skip.includes(client.sessionId)) return;
    const target = privateOf(harness, client).targetSessionId as string;
    harness.action(client, "submit_number", { number: numbers.get(target) });
  });
  return { harness, clients, numbers };
}

export function currentClient(fixture: NumeroFixture): FakeClient {
  const id = numeroState(fixture).currentTurnSessionId;
  return fixture.clients.find((c) => c.sessionId === id)!;
}

/** Plays 'Ya pregunté' and enough 'Siguiente' confirmations to advance the turn. */
export function finishTurnByQuorum(fixture: NumeroFixture): void {
  const current = currentClient(fixture);
  fixture.harness.action(current, "ask_done");
  for (const other of fixture.clients) {
    if (other !== current && fixture.harness.room.state.players.get(other.sessionId)?.connected) {
      fixture.harness.action(other, "confirm_next");
    }
  }
}
