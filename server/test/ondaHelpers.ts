import { vi } from "vitest";
import type { PartyRoomState } from "../src/state/PartyRoomState.js";
import { type FakeClient, TestPartyRoomHarness, createDeterministicRandom } from "./helpers.js";

export interface OndaFixture {
  harness: TestPartyRoomHarness;
  clients: FakeClient[];
}

export function ondaState(fixture: Pick<OndaFixture, "harness">) {
  return (fixture.harness.room.state as PartyRoomState).onda;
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

export async function setupOndaConfig(
  count: number,
  config: Record<string, unknown> = {},
  randomValues: number[] = [0.11, 0.73, 0.37, 0.52, 0.89, 0.24, 0.61, 0.05],
): Promise<OndaFixture> {
  const harness = await TestPartyRoomHarness.create({
    random: createDeterministicRandom(randomValues),
  });
  const clients = Array.from({ length: count }, (_, i) =>
    harness.join(`p${i + 1}`, `Jugador${i + 1}`),
  );
  harness.send(clients[0], "select_game", { gameId: "la-onda" });
  harness.send(clients[0], "start_game");
  if (Object.keys(config).length > 0) {
    harness.action(clients[0], "update_config", config);
  }
  return { harness, clients };
}

export async function setupOndaMatch(
  count: number,
  config: Record<string, unknown> = {},
  randomValues?: number[],
): Promise<OndaFixture> {
  vi.useFakeTimers();
  vi.setSystemTime(1_000);
  const fixture = await setupOndaConfig(count, config, randomValues);
  fixture.harness.action(fixture.clients[0], "start_round");
  return fixture;
}

export function clueGiverClient(fixture: OndaFixture): FakeClient {
  const id = ondaState(fixture).clueGiverSessionId;
  return fixture.clients.find((c) => c.sessionId === id)!;
}

export function guesserClients(fixture: OndaFixture): FakeClient[] {
  const id = ondaState(fixture).clueGiverSessionId;
  return fixture.clients.filter((c) => c.sessionId !== id);
}

/**
 * Plays a full turn (start_guessing -> all connected guessers lock -> advance 8 s reveal window).
 */
export function playTurn(
  fixture: OndaFixture,
  guessFor: (guesser: FakeClient, target: number) => number,
  advanceReveal = true,
): { clueGiver: FakeClient; target: number } {
  const giver = clueGiverClient(fixture);
  const target = privateOf(fixture.harness, giver).target as number;
  fixture.harness.action(giver, "start_guessing");
  for (const guesser of guesserClients(fixture)) {
    if (fixture.harness.room.state.players.get(guesser.sessionId)?.connected) {
      fixture.harness.action(guesser, "lock_guess", { value: guessFor(guesser, target) });
    }
  }
  if (advanceReveal) {
    vi.advanceTimersByTime(8_000);
  }
  return { clueGiver: giver, target };
}
