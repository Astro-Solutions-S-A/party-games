import { expect } from "vitest";
import type { ImpostorPrivateState } from "../src/games/impostor/ImpostorGame.js";
import {
  type FakeClient,
  TestPartyRoomHarness,
  createDeterministicRandom,
} from "./helpers.js";

export interface ImpostorRoles {
  impostor: FakeClient;
  crew: FakeClient[];
  secret: string;
}

export interface ImpostorRoundFixture {
  harness: TestPartyRoomHarness;
  clients: FakeClient[];
}

export function findImpostorAndCrew(
  harness: TestPartyRoomHarness,
  clients: FakeClient[],
): ImpostorRoles {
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

export async function setupImpostorRound(options: {
  names: readonly string[];
  randomValues: number[];
  config?: Record<string, unknown>;
  entries?: readonly string[];
}): Promise<ImpostorRoundFixture> {
  const harness = await TestPartyRoomHarness.create({
    random: createDeterministicRandom(options.randomValues),
  });
  const clients = options.names.map((name, idx) => harness.join(`p${idx + 1}`, name));

  harness.send(clients[0], "start_game");
  if (options.config) {
    harness.action(clients[0], "update_config", options.config);
  }
  harness.action(clients[0], "start_round");

  if (options.entries) {
    submitEntries(harness, clients, options.entries);
  }

  return { harness, clients };
}

export function submitEntries(
  harness: TestPartyRoomHarness,
  clients: readonly FakeClient[],
  entries: readonly string[],
): void {
  for (let i = 0; i < entries.length; i++) {
    harness.action(clients[i], "submit_entry", { text: entries[i] });
  }
}

export function requestVoteBy(
  harness: TestPartyRoomHarness,
  voters: readonly FakeClient[],
): void {
  for (const voter of voters) {
    harness.action(voter, "request_vote");
  }
}

export function castVotes(
  harness: TestPartyRoomHarness,
  votes: ReadonlyArray<[FakeClient, string]>,
): void {
  for (const [voter, targetSessionId] of votes) {
    harness.action(voter, "cast_vote", { targetSessionId });
  }
}

export function assertNoSecretLeak(
  harness: TestPartyRoomHarness,
  impostor: FakeClient,
  secret: string,
): void {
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
}
