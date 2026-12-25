import { vi } from "vitest";
import { RANKS, type Rank, SUITS, deckCountFor } from "../src/games/veintiuno/deck.js";
import type { PartyRoomState } from "../src/state/PartyRoomState.js";
import { type FakeClient, TestPartyRoomHarness } from "./helpers.js";

/** Makes Fisher-Yates swap nothing, so an unrigged shuffle keeps its input order. */
const NO_SWAP = 0.999999;

export interface Fixture {
  harness: TestPartyRoomHarness;
  clients: FakeClient[];
}

/**
 * Random values that make one round's shuffle deal `ranks` first: for each seat in join
 * order [hidden, visible], then one rank per later `draw_card`.
 */
function rigDeck(participants: number, ranks: readonly Rank[]): number[] {
  const deck: Rank[] = [];
  for (let d = 0; d < deckCountFor(participants); d++) {
    SUITS.forEach(() => deck.push(...RANKS));
  }
  const values: number[] = [];
  for (let i = deck.length - 1; i > 0; i--) {
    const wanted = ranks[deck.length - 1 - i];
    if (wanted === undefined) {
      values.push(NO_SWAP);
      continue;
    }
    const j = deck.slice(0, i + 1).indexOf(wanted);
    if (j === -1) {
      throw new Error(`No "${wanted}" left to rig`);
    }
    values.push((j + 0.5) / (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return values;
}

export async function setupConfig(count: number, queue: number[] = []): Promise<Fixture> {
  const harness = await TestPartyRoomHarness.create({
    random: () => queue.shift() ?? NO_SWAP,
  });
  const clients = Array.from({ length: count }, (_, i) =>
    harness.join(`p${i + 1}`, `Jugador${i + 1}`),
  );
  harness.send(clients[0], "select_game", { gameId: "veintiuno" });
  harness.send(clients[0], "start_game");
  return { harness, clients };
}

/** Starts a match with join-order seating and the given per-round rigged decks. */
export async function setupMatch(
  count: number,
  rounds: Rank[][] = [],
  config: Record<string, unknown> = {},
): Promise<Fixture> {
  vi.useFakeTimers();
  vi.setSystemTime(1_000);
  const queue: number[] = [];
  const fixture = await setupConfig(count, queue);
  if (Object.keys(config).length > 0) {
    fixture.harness.action(fixture.clients[0], "update_config", config);
  }
  queue.length = 0;
  queue.push(...Array<number>(count - 1).fill(NO_SWAP));
  queue.push(...rounds.flatMap((ranks) => rigDeck(count, ranks)));
  fixture.harness.action(fixture.clients[0], "start_round");
  return fixture;
}

export function stateOf(f: Fixture) {
  return (f.harness.room.state as PartyRoomState).veintiuno;
}

export function privateOf(f: Fixture, client: FakeClient): Record<string, any> {
  return f.harness.getLastMessage(client, "private_state") as Record<string, any>;
}

export function errorCode(f: Fixture, client: FakeClient): string | undefined {
  return (f.harness.getLastMessage(client, "error") as { code: string } | undefined)?.code;
}

export function handOf(f: Fixture, client: FakeClient) {
  return Array.from(stateOf(f).hands).find((hand) => hand.sessionId === client.sessionId)!;
}

export function scoreOf(f: Fixture, client: FakeClient): number {
  return f.harness.room.state.players.get(client.sessionId)!.score;
}

/** What 'Otra' sends: the deal on screen (match and round) and the face-up cards in it. */
export function drawRequest(f: Fixture, client: FakeClient) {
  return {
    roundNumber: (f.harness.room.state as PartyRoomState).roundNumber,
    currentRound: stateOf(f).currentRound,
    cardCount: handOf(f, client)?.cards.length ?? 1,
  };
}

export function draw(f: Fixture, client: FakeClient): void {
  f.harness.action(client, "draw_card", drawRequest(f, client));
}

export function standAll(f: Fixture, clients: readonly FakeClient[] = f.clients): void {
  clients.forEach((client) => f.harness.action(client, "stand"));
}

/** Casts `vote` for every listed client; the judged player's attempt is simply rejected. */
export function voteAll(
  f: Fixture,
  vote: "over" | "not_over",
  clients: readonly FakeClient[] = f.clients,
): void {
  for (const client of clients) {
    if (stateOf(f).subPhase === "voting") {
      f.harness.action(client, "cast_vote", { vote });
    }
  }
}

/** Plays out the current resolution, letting every vote and reveal window time out. */
export function finishResolution(f: Fixture): void {
  const round = stateOf(f).currentRound;
  while (
    stateOf(f).currentRound === round &&
    (stateOf(f).subPhase === "voting" || stateOf(f).subPhase === "reveal")
  ) {
    vi.advanceTimersByTime(stateOf(f).subPhase === "voting" ? 15_000 : 8_000);
  }
}
