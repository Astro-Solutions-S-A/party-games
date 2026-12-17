import { Client, CloseCode, type Room } from "@colyseus/sdk";
import {
  fetchServerBuildId,
  reloadIfBuildMismatch,
} from "./buildVersion.ts";
import { resolveServerEndpoint } from "./endpoint.ts";
import { translateConnectionError } from "./errors.ts";
import {
  bindRoomHandlers,
  configureRoomReconnection,
} from "./roomBindings.ts";
import { extractSyncedSnapshot } from "./snapshot.ts";
import {
  clearSavedSession,
  loadSavedSession,
  savePlayerName,
  saveSession,
} from "./storage.ts";
import type {
  ConnectionStatus,
  GamePrivateState,
  PartyRoomSnapshot,
} from "./types.ts";

const ROOM_NAME = "party";

export function getServerEndpoint(): string {
  return resolveServerEndpoint({
    configured: import.meta.env.VITE_SERVER_URL,
    isDev: import.meta.env.DEV,
    location: window.location,
  });
}

function reloadIfStaleBuild(): Promise<boolean> {
  return reloadIfBuildMismatch({
    clientBuildId: __BUILD_ID__,
    isDev: import.meta.env.DEV,
    fetchServerBuildId: () => fetchServerBuildId(getServerEndpoint()),
    storage: window.sessionStorage,
    reload: () => window.location.reload(),
  });
}

export interface PartyStoreSnapshot {
  connectionStatus: ConnectionStatus;
  roomState: PartyRoomSnapshot | null;
  sessionId: string;
  privateState: GamePrivateState | null;
  errorMessage: string | null;
  errorCode: string | null;
  infoMessage: string | null;
  bootstrappingReconnect: boolean;
}

export class PartySessionStore {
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
    errorCode: null,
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
    const next = { ...this.snapshot, ...patch };
    if ("errorMessage" in patch && !("errorCode" in patch)) {
      next.errorCode = null;
    }
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private resetDisconnected(extra: Partial<PartyStoreSnapshot> = {}): void {
    clearSavedSession();
    this.lastPersistedToken = "";
    this.update({
      connectionStatus: "disconnected",
      roomState: null,
      sessionId: "",
      privateState: null,
      ...extra,
    });
  }

  private ensureBootstrapped(): void {
    if (!this.lifecycleBound && typeof window !== "undefined") {
      this.lifecycleBound = true;
      document.addEventListener("visibilitychange", this.handleVisibilityOrOnline);
      window.addEventListener("online", this.handleVisibilityOrOnline);
    }

    if (this.bootstrapStarted) return;
    this.bootstrapStarted = true;

    if (loadSavedSession()) {
      void this.tryReconnectFromSaved(true);
    }
  }

  private handleVisibilityOrOnline = (): void => {
    if (document.visibilityState === "hidden") return;
    if (!this.room && !this.reconnectInFlight && loadSavedSession()) {
      void this.tryReconnectFromSaved(false);
    }
  };

  private async tryReconnectFromSaved(
    isInitialBootstrap: boolean,
  ): Promise<void> {
    const saved = loadSavedSession();
    if (!saved || this.reconnectInFlight || this.room) return;

    this.reconnectInFlight = true;
    this.update({
      connectionStatus: "reconnecting",
      bootstrappingReconnect: isInitialBootstrap,
      errorMessage: null,
    });

    try {
      // A stale bundle reloads here; the saved token then rejoins the same seat.
      if (await reloadIfStaleBuild()) return;
      const room = await this.client.reconnect(saved.reconnectionToken);
      this.currentPlayerName = saved.playerName;
      this.attachRoom(room, saved.playerName);
      this.update({
        bootstrappingReconnect: false,
        infoMessage: "Sesión retomada correctamente.",
      });
    } catch (err) {
      const message = translateConnectionError(err, "reconnect");
      this.resetDisconnected({
        bootstrappingReconnect: false,
        infoMessage: isInitialBootstrap ? message : null,
        errorMessage: isInitialBootstrap ? null : message,
      });
    } finally {
      this.reconnectInFlight = false;
    }
  }

  private persistToken(room: Room<any, any>, roomCodeHint?: string): void {
    const token = room.reconnectionToken;
    if (!token || token === this.lastPersistedToken) return;
    this.lastPersistedToken = token;
    const roomCode =
      roomCodeHint || this.snapshot.roomState?.roomCode || room.roomId;
    saveSession({
      reconnectionToken: token,
      roomCode,
      playerName: this.currentPlayerName,
      savedAt: Date.now(),
    });
  }

  private handleRoomReconnect(room: Room<any, any>): void {
    // Colyseus 0.18 rotates `room.reconnectionToken` right after onReconnect returns.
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
  }

  private handleRoomLeave(code: number): void {
    this.room = null;
    const wasIntentional =
      this.intentionalLeave || code === CloseCode.CONSENTED;
    this.intentionalLeave = false;

    if (wasIntentional) {
      this.resetDisconnected({ errorMessage: null });
      return;
    }

    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      this.update({ connectionStatus: "reconnecting" });
      return;
    }

    this.resetDisconnected({
      errorMessage:
        "Se perdió la conexión con la sala. Puedes volver a unirte o crear una nueva.",
    });
  }

  private attachRoom(room: Room<any, any>, playerName: string): void {
    this.room = room;
    this.intentionalLeave = false;
    this.currentPlayerName = playerName;

    configureRoomReconnection(room);
    this.persistToken(room, room.roomId);

    // Only seed from room.state if it is already fully decoded; otherwise the
    // first onStateChange publishes it (see bindRoomHandlers).
    const seeded = room.state ? extractSyncedSnapshot(room.state) : null;
    this.update({
      connectionStatus: seeded ? "connected" : "connecting",
      roomState: seeded,
      sessionId: room.sessionId,
      errorMessage: null,
    });

    bindRoomHandlers(room, {
      isCurrentRoom: (candidate) => this.room === candidate,
      onState: (activeRoom, nextSnapshot) => {
        this.persistToken(activeRoom, nextSnapshot.roomCode);
        this.update({
          roomState: nextSnapshot,
          sessionId: activeRoom.sessionId,
          ...(this.snapshot.connectionStatus === "connecting"
            ? { connectionStatus: "connected" as const }
            : {}),
        });
      },
      onPrivateState: (privateState) => this.update({ privateState }),
      onServerError: (errorMessage, errorCode) =>
        this.update({ errorMessage, errorCode }),
      onNotice: (infoMessage) => this.update({ infoMessage }),
      onDrop: () => this.update({ connectionStatus: "reconnecting" }),
      onReconnect: (activeRoom) => this.handleRoomReconnect(activeRoom),
      onLeave: (_activeRoom, code) => this.handleRoomLeave(code),
    });

    room.send("request_private_state", {});
  }

  private async connectToRoom(
    context: "create" | "join",
    playerName: string,
    openRoom: () => Promise<Room<any, any>>,
  ): Promise<void> {
    this.update({
      connectionStatus: "connecting",
      errorMessage: null,
      infoMessage: null,
    });

    try {
      if (await reloadIfStaleBuild()) return;
      clearSavedSession();
      this.lastPersistedToken = "";
      const room = await openRoom();
      savePlayerName(playerName);
      this.attachRoom(room, playerName);
    } catch (err) {
      this.update({
        connectionStatus: "disconnected",
        errorMessage: translateConnectionError(err, context),
      });
    }
  }

  async createRoom(name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) {
      this.update({ errorMessage: "Ingresa tu nombre para crear la sala." });
      return;
    }
    await this.connectToRoom("create", trimmed, () =>
      this.client.create(ROOM_NAME, { name: trimmed }),
    );
  }

  async joinRoom(code: string, name: string): Promise<void> {
    const trimmedName = name.trim();
    const cleanCode = code.trim().toUpperCase();

    if (!trimmedName) {
      this.update({ errorMessage: "Ingresa tu nombre para unirte." });
      return;
    }
    if (cleanCode.length !== 4) {
      this.update({ errorMessage: "Ingresa un código de sala de 4 letras." });
      return;
    }
    await this.connectToRoom("join", trimmedName, () =>
      this.client.joinById(cleanCode, { name: trimmedName }),
    );
  }

  async leaveRoom(): Promise<void> {
    const activeRoom = this.room;
    this.intentionalLeave = true;
    if (activeRoom) {
      try {
        await activeRoom.leave(true);
      } catch {
        // Ignore errors on leave
      }
    }
    this.room = null;
    this.resetDisconnected({ errorMessage: null, infoMessage: null });
  }

  private send(type: string, payload: Record<string, unknown> = {}): void {
    if (!this.room) return;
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

  resetScores(): void {
    this.send("reset_scores");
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
