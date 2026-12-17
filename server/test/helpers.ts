import { type Client, ClientState, Deferred } from "@colyseus/core";
import { PartyRoom, type PartyRoomCreateOptions } from "../src/rooms/PartyRoom.js";
import { RoomCodeRegistry } from "../src/rooms/roomCode.js";

export interface RecordedMessage {
  type: string | number;
  payload: unknown;
}

export interface FakeClient {
  sessionId: string;
  reconnectionToken: string;
  state: number;
  auth: unknown;
  sentMessages: RecordedMessage[];
  send: (type: string | number, payload?: unknown) => void;
  leave: () => void;
}

export function createFakeClient(sessionId: string): FakeClient {
  const sentMessages: RecordedMessage[] = [];
  return {
    sessionId,
    reconnectionToken: `token_${sessionId}`,
    state: ClientState.JOINED,
    auth: undefined,
    sentMessages,
    send(type: string | number, payload?: unknown) {
      // Deep clone JSON payload so later mutations cannot hide leaked values.
      const cloned =
        payload === undefined ? undefined : JSON.parse(JSON.stringify(payload));
      sentMessages.push({ type, payload: cloned });
    },
    leave() {
      this.state = ClientState.CLOSED;
    },
  };
}

type MessageCallback = (client: Client, payload?: unknown) => unknown;

interface PendingReconnection {
  client: FakeClient;
  deferred: Deferred<Client>;
  timer: ReturnType<typeof setTimeout>;
  settled: boolean;
}

/**
 * Harness wrapping real PartyRoom for deterministic unit & lifecycle testing,
 * capturing every per-client message and simulating Colyseus 0.18 onDrop /
 * allowReconnection / onReconnect / onLeave transitions.
 */
export class TestPartyRoomHarness {
  readonly room: PartyRoom;
  private readonly handlers = new Map<string, MessageCallback>();
  private readonly pendingReconnections = new Map<string, PendingReconnection>();
  private readonly clientsById = new Map<string, FakeClient>();

  private constructor(room: PartyRoom) {
    this.room = room;
  }

  static async create(options: PartyRoomCreateOptions = {}): Promise<TestPartyRoomHarness> {
    const room = new PartyRoom();
    const harness = new TestPartyRoomHarness(room);

    // Capture registered onMessage handlers directly so tests can dispatch messages cleanly.
    const originalOnMessage = room.onMessage.bind(room);
    (room as unknown as { onMessage: (type: string, cb: MessageCallback) => unknown }).onMessage = (
      type: string,
      cb: MessageCallback,
    ) => {
      harness.handlers.set(type, cb);
      return originalOnMessage(type, cb);
    };

    // Simulate Colyseus 0.18 allowReconnection timer -> onLeave on expiry.
    (
      room as unknown as {
        allowReconnection: (client: Client, seconds: number | "manual") => Deferred<Client>;
      }
    ).allowReconnection = (client: Client, seconds: number | "manual") => {
      const deferred = new Deferred<Client>();
      const fakeClient = harness.clientsById.get(client.sessionId)!;
      const ms = seconds === "manual" ? 60_000 : seconds * 1000;

      const entry: PendingReconnection = {
        client: fakeClient,
        deferred,
        settled: false,
        timer: setTimeout(() => {
          if (entry.settled) return;
          entry.settled = true;
          harness.pendingReconnections.delete(client.sessionId);
          deferred.reject(new Error("reconnection timed out"));
          room.onLeave(fakeClient as unknown as Client);
        }, ms),
      };
      // Prevent unhandled rejection when grace period expires naturally.
      deferred.catch(() => {});
      harness.pendingReconnections.set(client.sessionId, entry);
      return deferred;
    };

    // Record room-wide broadcasts on every fake client (real broadcast needs transports).
    (room as unknown as { broadcast: (type: string, payload?: unknown) => void }).broadcast = (
      type: string,
      payload?: unknown,
    ) => {
      for (const client of harness.clientsById.values()) {
        client.send(type, payload);
      }
    };

    await room.onCreate({
      codeRegistry: options.codeRegistry ?? new RoomCodeRegistry(),
      ...options,
    });

    return harness;
  }

  join(sessionId: string, name: string): FakeClient {
    const client = createFakeClient(sessionId);
    const auth = this.room.onAuth(client as unknown as Client, { name });
    client.auth = auth;
    this.clientsById.set(sessionId, client);
    this.room.clients.push(client as unknown as Client);
    this.room.onJoin(client as unknown as Client, { name }, auth);
    return client;
  }

  send(client: FakeClient, type: string, payload?: unknown): void {
    const handler = this.handlers.get(type);
    if (!handler) {
      throw new Error(`No message handler registered for "${type}"`);
    }
    handler(client as unknown as Client, payload);
  }

  action(client: FakeClient, action: string, payload?: Record<string, unknown>): void {
    this.send(client, "game_action", { action, payload });
  }

  drop(client: FakeClient): void {
    this.room.clients.delete(client as unknown as Client);
    this.room.onDrop(client as unknown as Client);
  }

  reconnect(client: FakeClient): void {
    const pending = this.pendingReconnections.get(client.sessionId);
    if (!pending || pending.settled) {
      throw new Error(`No active reconnection window for "${client.sessionId}"`);
    }
    pending.settled = true;
    clearTimeout(pending.timer);
    this.pendingReconnections.delete(client.sessionId);
    pending.deferred.resolve(client as unknown as Client);

    this.room.clients.push(client as unknown as Client);
    this.room.onReconnect(client as unknown as Client);
  }

  leaveConsented(client: FakeClient): void {
    const pending = this.pendingReconnections.get(client.sessionId);
    if (pending && !pending.settled) {
      pending.settled = true;
      clearTimeout(pending.timer);
      this.pendingReconnections.delete(client.sessionId);
    }
    this.room.clients.delete(client as unknown as Client);
    this.room.onLeave(client as unknown as Client);
  }

  dispose(): void {
    for (const pending of this.pendingReconnections.values()) {
      pending.settled = true;
      clearTimeout(pending.timer);
    }
    this.pendingReconnections.clear();
    this.room.onDispose();
  }

  getLastMessage(client: FakeClient, type: string): unknown {
    for (let i = client.sentMessages.length - 1; i >= 0; i--) {
      if (client.sentMessages[i].type === type) {
        return client.sentMessages[i].payload;
      }
    }
    return undefined;
  }

  getMessages(client: FakeClient, type: string): unknown[] {
    return client.sentMessages
      .filter((m) => m.type === type)
      .map((m) => m.payload);
  }
}

export function createDeterministicRandom(values: number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length];
    idx++;
    return val;
  };
}
