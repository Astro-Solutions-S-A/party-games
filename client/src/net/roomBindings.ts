import type { Room } from "@colyseus/sdk";
import { parseNumeroPrivateState } from "./numeroPrivate.ts";
import { parseOndaPrivateState } from "./ondaPrivate.ts";
import { extractSyncedSnapshot } from "./snapshot.ts";
import { parseVeintiunoPrivateState } from "./veintiunoPrivate.ts";
import type {
  GamePrivateState,
  ImpostorPrivateState,
  PartyRoomSnapshot,
  ServerErrorPayload,
} from "./types.ts";

export interface RoomBindingCallbacks {
  isCurrentRoom: (room: Room<any, any>) => boolean;
  onState: (room: Room<any, any>, snapshot: PartyRoomSnapshot) => void;
  onPrivateState: (privateState: GamePrivateState) => void;
  onServerError: (message: string, code: string | null) => void;
  onNotice: (message: string) => void;
  onDrop: () => void;
  onReconnect: (room: Room<any, any>) => void;
  onLeave: (room: Room<any, any>, code: number) => void;
}

export function configureRoomReconnection(room: Room<any, any>): void {
  // Allow immediate automatic reconnection even if the phone locks right after joining,
  // and keep retrying throughout the 60s server grace window.
  room.reconnection.enabled = true;
  room.reconnection.minUptime = 0;
  room.reconnection.maxRetries = 20;
  room.reconnection.delay = 300;
  room.reconnection.minDelay = 300;
  room.reconnection.maxDelay = 3000;
}

export function parseImpostorPrivateState(
  payload: unknown,
): ImpostorPrivateState | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }
  const record = payload as Record<string, unknown>;
  if (record.gameId !== "impostor") {
    return null;
  }

  return {
    gameId: "impostor",
    roundNumber:
      typeof record.roundNumber === "number" ? record.roundNumber : 0,
    role:
      record.role === "impostor" || record.role === "crew" ? record.role : null,
    secret: typeof record.secret === "string" ? record.secret : undefined,
    myEntries: Array.isArray(record.myEntries)
      ? record.myEntries.filter(
          (entry): entry is string => typeof entry === "string",
        )
      : undefined,
  };
}

export function bindRoomHandlers(
  room: Room<any, any>,
  callbacks: RoomBindingCallbacks,
): void {
  room.onStateChange((state: unknown) => {
    if (!callbacks.isCurrentRoom(room)) return;
    const snapshot = extractSyncedSnapshot(state);
    if (snapshot) callbacks.onState(room, snapshot);
  });

  room.onMessage("private_state", (payload: unknown) => {
    if (!callbacks.isCurrentRoom(room)) return;
    const parsed =
      parseImpostorPrivateState(payload) ??
      parseNumeroPrivateState(payload) ??
      parseOndaPrivateState(payload) ??
      parseVeintiunoPrivateState(payload);
    if (parsed) {
      callbacks.onPrivateState(parsed);
    }
  });

  room.onMessage("error", (payload: ServerErrorPayload) => {
    if (!callbacks.isCurrentRoom(room)) return;
    const message =
      typeof payload?.message === "string" && payload.message.trim().length > 0
        ? payload.message
        : "No se pudo completar esa acción.";
    callbacks.onServerError(
      message,
      typeof payload?.code === "string" ? payload.code : null,
    );
  });

  room.onMessage("notice", (payload: { message?: unknown }) => {
    if (!callbacks.isCurrentRoom(room)) return;
    if (typeof payload?.message === "string" && payload.message.trim().length > 0) {
      callbacks.onNotice(payload.message);
    }
  });

  room.onDrop(() => {
    if (!callbacks.isCurrentRoom(room)) return;
    callbacks.onDrop();
  });

  room.onReconnect(() => {
    if (!callbacks.isCurrentRoom(room)) return;
    callbacks.onReconnect(room);
  });

  room.onLeave((code: number) => {
    if (!callbacks.isCurrentRoom(room)) return;
    callbacks.onLeave(room, code);
  });
}
