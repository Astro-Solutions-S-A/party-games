import { Client, CloseCode, type Room } from "@colyseus/sdk";
import { useSyncExternalStore } from "react";
import { translateConnectionError } from "./errors.ts";
import { extractRoomSnapshot } from "./snapshot.ts";
import {
  clearSavedSession,
  loadSavedSession,
  savePlayerName,
  saveSession,
} from "./storage.ts";
import type {
  ConnectionStatus,
  ImpostorPrivateState,
  PartyRoomSnapshot,
  ServerErrorPayload,
} from "./types.ts";

const ROOM_NAME = "party";

export function getServerEndpoint(): string {
  const configured = import.meta.env.VITE_SERVER_URL;
  if (typeof configured === "string" && configured.trim().length > 0) {
    return configured.trim();
  }
  if (import.meta.env.DEV) {
    return `${window.location.protocol}//${window.location.hostname}:2567`;
  }
  return window.location.origin;
}

export interface PartyStoreSnapshot {
  connectionStatus: ConnectionStatus;
  roomState: PartyRoomSnapshot | null;
  sessionId: string;
  privateState: ImpostorPrivateState | null;
  errorMessage: string | null;
  infoMessage: string | null;
  bootstrappingReconnect: boolean;
}

class PartySessionStore {
  private client: Client;
  private room: Room<any, any> | null = null;
  private listeners = new Set<() => void>();
  private lastPersistedToken = "";
  private currentPlayerName = "";
  private intentionalLeave = false;
  private bootstrapStarted = false;
  private reconnectInFlight = false;
  private lifecycleBound = false;

  private snapshot: PartyStoreSnapshot = {
    connectionStatus: "disconnected",
    roomState: null,
    sessionId: "",
    privateState: null,
    errorMessage: null,
    infoMessage: null,
    bootstrappingReconnect: false,
  };

  constructor() {
    this.client = new Client(getServerEndpoint());
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    this.ensureBootstrapped();
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): PartyStoreSnapshot => this.snapshot;

  private update(patch: Partial<PartyStoreSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private ensureBootstrapped(): void {
    if (!this.lifecycleBound && typeof window !== "undefined") {
      this.lifecycleBound = true;
      document.addEventListener("visibilitychange", this.handleVisibilityOrOnline);
      window.addEventListener("online", this.handleVisibilityOrOnline);
    }

    if (this.bootstrapStarted) {
      return;
    }
    this.bootstrapStarted = true;

    const saved = loadSavedSession();
    if (!saved) {
      return;
    }

    void this.tryReconnectFromSaved(true);
  }

  private handleVisibilityOrOnline = (): void => {
    if (document.visibilityState === "hidden") {
      return;
    }
    if (!this.room && !this.reconnectInFlight) {
      const saved = loadSavedSession();
      if (saved) {
        void this.tryReconnectFromSaved(false);
      }
    }
  };

  private async tryReconnectFromSaved(isInitialBootstrap: boolean): Promise<void> {
    const saved = loadSavedSession();
    if (!saved || this.reconnectInFlight || this.room) {
      return;
    }

    this.reconnectInFlight = true;
    this.update({
      connectionStatus: "reconnecting",
      bootstrappingReconnect: isInitialBootstrap,
      errorMessage: null,
    });

    try {
      const room = await this.client.reconnect(saved.reconnectionToken);
      this.currentPlayerName = saved.playerName;
      this.attachRoom(room, saved.playerName);
      this.update({
        bootstrappingReconnect: false,
        infoMessage: "Sesión retomada correctamente.",
      });
    } catch (err) {
      clearSavedSession();
      this.lastPersistedToken = "";
      this.update({
        connectionStatus: "disconnected",
        roomState: null,
        sessionId: "",
        privateState: null,
        bootstrappingReconnect: false,
        infoMessage: isInitialBootstrap
          ? translateConnectionError(err, "reconnect")
          : null,
        errorMessage: isInitialBootstrap
          ? null
          : translateConnectionError(err, "reconnect"),
      });
    } finally {
      this.reconnectInFlight = false;
    }
  }

  private persistToken(room: Room<any, any>, roomCodeHint?: string): void {
    const token = room.reconnectionToken;
    if (!token || token === this.lastPersistedToken) {
      return;
    }
    this.lastPersistedToken = token;
    const roomCode = roomCodeHint || this.snapshot.roomState?.roomCode || room.roomId;
    saveSession({
      reconnectionToken: token,
      roomCode,
      playerName: this.currentPlayerName,
      savedAt: Date.now(),
    });
  }

  private attachRoom(room: Room<any, any>, playerName: string): void {
    this.room = room;
    this.intentionalLeave = false;
    this.currentPlayerName = playerName;

    // Allow immediate automatic reconnection even if the phone locks right after joining,
    // and keep retrying throughout the 60s server grace window.
    room.reconnection.enabled = true;
    room.reconnection.minUptime = 0;
    room.reconnection.maxRetries = 20;
    room.reconnection.delay = 300;
    room.reconnection.minDelay = 300;
    room.reconnection.maxDelay = 3000;

    this.persistToken(room, room.roomId);

    const initialState = room.state ? extractRoomSnapshot(room.state) : null;
    this.update({
      connectionStatus: "connected",
      roomState: initialState,
      sessionId: room.sessionId,
      errorMessage: null,
    });

    room.onStateChange((state: unknown) => {
      if (this.room !== room) {
        return;
      }
      const nextSnapshot = extractRoomSnapshot(state);
      this.persistToken(room, nextSnapshot.roomCode);
      this.update({
        roomState: nextSnapshot,
        sessionId: room.sessionId,
      });
    });

    room.onMessage("private_state", (payload: unknown) => {
      if (this.room !== room) {
        return;
      }
      if (payload && typeof payload === "object") {
        const record = payload as Record<string, unknown>;
        if (record.gameId === "impostor") {
          const parsed: ImpostorPrivateState = {
            gameId: "impostor",
            roundNumber:
              typeof record.roundNumber === "number" ? record.roundNumber : 0,
            role:
              record.role === "impostor" || record.role === "crew"
                ? record.role
                : null,
            secret:
              typeof record.secret === "string" ? record.secret : undefined,
            myEntries: Array.isArray(record.myEntries)
              ? record.myEntries.filter(
                  (entry): entry is string => typeof entry === "string",
                )
              : undefined,
          };
          this.update({ privateState: parsed });
        }
      }
    });

    room.onMessage("error", (payload: ServerErrorPayload) => {
      if (this.room !== room) {
        return;
      }
      const message =
        typeof payload?.message === "string" && payload.message.trim().length > 0
          ? payload.message
          : "No se pudo completar esa acción.";
      this.update({ errorMessage: message });
    });

    room.onDrop(() => {
      if (this.room !== room) {
        return;
      }
      this.update({ connectionStatus: "reconnecting" });
    });

    room.onReconnect(() => {
      if (this.room !== room) {
        return;
      }
      // Colyseus 0.18 rotates `room.reconnectionToken` in the `finally` block right
      // after `onReconnect.invoke()` returns, so capture it in a microtask.
      queueMicrotask(() => {
        if (this.room === room) {
          this.persistToken(room);
        }
      });
      this.update({
        connectionStatus: "connected",
        errorMessage: null,
        infoMessage: "Conexión restablecida.",
      });
      room.send("request_private_state", {});
    });

    room.onLeave((code: number) => {
      if (this.room !== room) {
        return;
      }
      this.room = null;

      const wasIntentional =
        this.intentionalLeave || code === CloseCode.CONSENTED;
      this.intentionalLeave = false;

      if (wasIntentional) {
        clearSavedSession();
        this.lastPersistedToken = "";
        this.update({
          connectionStatus: "disconnected",
          roomState: null,
          sessionId: "",
          privateState: null,
          errorMessage: null,
        });
        return;
      }

      // If the tab is hidden (e.g., phone locked), keep the saved token so
      // visibilitychange/reload can still attempt recovery within the 60 s grace window.
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        this.update({
          connectionStatus: "reconnecting",
        });
        return;
      }

      clearSavedSession();
      this.lastPersistedToken = "";
      this.update({
        connectionStatus: "disconnected",
        roomState: null,
        sessionId: "",
        privateState: null,
        errorMessage:
          "Se perdió la conexión con la sala. Puedes volver a unirte o crear una nueva.",
      });
    });

    // Request private state explicitly in case the initial onJoin private_state
    // arrived before handlers were attached.
    room.send("request_private_state", {});
  }

  async createRoom(name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) {
      this.update({ errorMessage: "Ingresa tu nombre para crear la sala." });
      return;
    }

    this.update({
      connectionStatus: "connecting",
      errorMessage: null,
      infoMessage: null,
    });

    try {
      clearSavedSession();
      this.lastPersistedToken = "";
      const room = await this.client.create(ROOM_NAME, { name: trimmed });
      savePlayerName(trimmed);
      this.attachRoom(room, trimmed);
    } catch (err) {
      this.update({
        connectionStatus: "disconnected",
        errorMessage: translateConnectionError(err, "create"),
      });
    }
  }

  async joinRoom(code: string, name: string): Promise<void> {
    const trimmedName = name.trim();
    const cleanCode = code.trim().toUpperCase();

    if (!trimmedName) {
      this.update({ errorMessage: "Ingresa tu nombre para unirte." });
      return;
    }

    if (cleanCode.length !== 4) {
      this.update({
        errorMessage: "Ingresa un código de sala de 4 letras.",
      });
      return;
    }

    this.update({
      connectionStatus: "connecting",
      errorMessage: null,
      infoMessage: null,
    });

    try {
      clearSavedSession();
      this.lastPersistedToken = "";
      const room = await this.client.joinById(cleanCode, { name: trimmedName });
      savePlayerName(trimmedName);
      this.attachRoom(room, trimmedName);
    } catch (err) {
      this.update({
        connectionStatus: "disconnected",
        errorMessage: translateConnectionError(err, "join"),
      });
    }
  }

  async leaveRoom(): Promise<void> {
    const activeRoom = this.room;
    this.intentionalLeave = true;
    clearSavedSession();
    this.lastPersistedToken = "";

    if (activeRoom) {
      try {
        await activeRoom.leave(true);
      } catch {
        // Ignore errors on leave
      }
    }

    this.room = null;
    this.update({
      connectionStatus: "disconnected",
      roomState: null,
      sessionId: "",
      privateState: null,
      errorMessage: null,
      infoMessage: null,
    });
  }

  private send(type: string, payload: Record<string, unknown> = {}): void {
    if (!this.room) {
      return;
    }
    this.update({ errorMessage: null });
    this.room.send(type, payload);
  }

  selectGame(gameId: string): void {
    this.send("select_game", { gameId });
  }

  startGame(): void {
    this.send("start_game");
  }

  returnToLobby(): void {
    this.send("return_to_lobby");
  }

  newRound(): void {
    this.send("new_round");
  }

  openConfig(): void {
    this.send("open_config");
  }

  sendGameAction(action: string, payload?: Record<string, unknown>): void {
    this.send("game_action", payload ? { action, payload } : { action });
  }

  clearError(): void {
    if (this.snapshot.errorMessage !== null) {
      this.update({ errorMessage: null });
    }
  }

  clearInfo(): void {
    if (this.snapshot.infoMessage !== null) {
      this.update({ infoMessage: null });
    }
  }
}

const partyStore = new PartySessionStore();

const partyActions = {
  createRoom: (name: string) => partyStore.createRoom(name),
  joinRoom: (code: string, name: string) => partyStore.joinRoom(code, name),
  leaveRoom: () => partyStore.leaveRoom(),
  selectGame: (gameId: string) => partyStore.selectGame(gameId),
  startGame: () => partyStore.startGame(),
  returnToLobby: () => partyStore.returnToLobby(),
  newRound: () => partyStore.newRound(),
  openConfig: () => partyStore.openConfig(),
  sendGameAction: (action: string, payload?: Record<string, unknown>) =>
    partyStore.sendGameAction(action, payload),
  clearError: () => partyStore.clearError(),
  clearInfo: () => partyStore.clearInfo(),
};

export interface UsePartyRoomResult extends PartyStoreSnapshot {
  createRoom: (name: string) => Promise<void>;
  joinRoom: (code: string, name: string) => Promise<void>;
  leaveRoom: () => Promise<void>;
  selectGame: (gameId: string) => void;
  startGame: () => void;
  returnToLobby: () => void;
  newRound: () => void;
  openConfig: () => void;
  sendGameAction: (action: string, payload?: Record<string, unknown>) => void;
  clearError: () => void;
  clearInfo: () => void;
}

export function usePartyRoom(): UsePartyRoomResult {
  const snapshot = useSyncExternalStore(
    partyStore.subscribe,
    partyStore.getSnapshot,
    partyStore.getSnapshot,
  );

  return {
    ...snapshot,
    ...partyActions,
  };
}
