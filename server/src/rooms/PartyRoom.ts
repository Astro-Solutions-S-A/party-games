import { type Client, Room, ServerError, matchMaker } from "@colyseus/core";
import {
  GAME_CATALOG,
  createGameModule,
  getGameCatalogEntry,
} from "../games/catalog.js";
import type { GameModule, GameRoomContext } from "../games/types.js";
import {
  GameCatalogItem,
  PartyRoomState,
  PlayerState,
  type RoomPhase,
} from "../state/PartyRoomState.js";
import {
  RoomCodeRegistry,
  generateUniqueRoomCode,
  globalRoomCodeRegistry,
} from "./roomCode.js";

export const DEFAULT_RECONNECTION_GRACE_SECONDS = 60;
export const MAX_PLAYERS_PER_ROOM = 16;
export const MAX_PLAYER_NAME_LENGTH = 24;

export interface PartyRoomCreateOptions {
  name?: string;
  reconnectionGraceSeconds?: number;
  random?: () => number;
  codeRegistry?: RoomCodeRegistry;
}

export interface PartyRoomJoinOptions {
  name?: string;
}

export interface PartyRoomAuth {
  name: string;
}

export class PartyRoom extends Room<{ state: PartyRoomState }> {
  maxClients = MAX_PLAYERS_PER_ROOM;

  private reconnectionGraceSeconds = DEFAULT_RECONNECTION_GRACE_SECONDS;
  private randomFn: () => number = Math.random;
  private codeRegistry: RoomCodeRegistry = globalRoomCodeRegistry;
  private joinSequence = 0;
  private activeGame!: GameModule;
  private gameContext!: GameRoomContext;

  async onCreate(options: PartyRoomCreateOptions = {}): Promise<void> {
    if (
      typeof options.reconnectionGraceSeconds === "number" &&
      Number.isFinite(options.reconnectionGraceSeconds) &&
      options.reconnectionGraceSeconds > 0
    ) {
      this.reconnectionGraceSeconds = options.reconnectionGraceSeconds;
    }

    if (typeof options.random === "function") {
      this.randomFn = options.random;
    }

    if (options.codeRegistry instanceof RoomCodeRegistry) {
      this.codeRegistry = options.codeRegistry;
    }

    const code = await generateUniqueRoomCode(
      async (candidate) => {
        if (this.codeRegistry.has(candidate)) {
          return true;
        }
        const driver = matchMaker.driver as
          | { has?: (id: string) => boolean | Promise<boolean> }
          | undefined;
        if (driver && typeof driver.has === "function") {
          return Boolean(await driver.has(candidate));
        }
        return false;
      },
      { random: this.randomFn },
    );

    this.codeRegistry.reserve(code);
    this.roomId = code;

    const state = new PartyRoomState();
    state.roomCode = code;
    state.phase = "lobby";
    state.selectedGameId = "impostor";
    state.roundNumber = 0;

    for (const meta of GAME_CATALOG) {
      const item = new GameCatalogItem();
      item.id = meta.id;
      item.name = meta.name;
      item.description = meta.description;
      item.enabled = meta.enabled;
      item.badge = meta.badge;
      item.minPlayers = meta.minPlayers;
      state.games.push(item);
    }

    this.state = state;
    this.gameContext = this.createGameContext();
    this.activeGame = createGameModule("impostor");
    this.activeGame.initialize(this.gameContext);

    this.registerMessageHandlers();
  }

  onAuth(_client: Client, options: PartyRoomJoinOptions = {}): PartyRoomAuth {
    const rawName = typeof options?.name === "string" ? options.name : "";
    const trimmedName = rawName.trim();

    if (trimmedName.length === 0 || trimmedName.length > MAX_PLAYER_NAME_LENGTH) {
      throw new ServerError(
        400,
        `Ingresa un nombre válido (entre 1 y ${MAX_PLAYER_NAME_LENGTH} caracteres).`,
      );
    }

    if (this.state.phase === "round" || this.state.phase === "vote") {
      throw new ServerError(
        403,
        "La partida ya está en curso. Podrás unirte cuando termine la ronda.",
      );
    }

    const normalized = trimmedName.toLowerCase();
    for (const existing of this.state.players.values()) {
      if (existing.name.trim().toLowerCase() === normalized) {
        throw new ServerError(
          409,
          "Ya existe un jugador con ese nombre en la sala.",
        );
      }
    }

    return { name: trimmedName };
  }

  onJoin(
    client: Client,
    options: PartyRoomJoinOptions = {},
    auth?: PartyRoomAuth,
  ): void {
    const name = (auth?.name ?? options?.name ?? "").trim() || "Jugador";

    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.name = name;
    player.score = 0;
    player.connected = true;
    player.joinOrder = ++this.joinSequence;

    this.state.players.set(client.sessionId, player);

    if (!this.state.hostSessionId) {
      this.state.hostSessionId = client.sessionId;
    }

    this.activeGame.syncPrivateStateForPlayer(this.gameContext, client.sessionId);
  }

  onDrop(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = false;
    }

    this.activeGame.onPlayerDropped(this.gameContext, client.sessionId);
    this.allowReconnection(client, this.reconnectionGraceSeconds);
  }

  onReconnect(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (player) {
      player.connected = true;
    }

    this.activeGame.onPlayerReconnected(this.gameContext, client.sessionId);
  }

  onLeave(client: Client): void {
    this.state.players.delete(client.sessionId);

    if (this.state.hostSessionId === client.sessionId) {
      this.state.hostSessionId = this.selectNextHostSessionId();
    }

    this.activeGame.onPlayerLeft(this.gameContext, client.sessionId);
  }

  onDispose(): void {
    if (this.state?.roomCode) {
      this.codeRegistry.release(this.state.roomCode);
    }
  }

  private registerMessageHandlers(): void {
    this.onMessage("select_game", (client, message: { gameId?: unknown } = {}) => {
      if (!this.isHost(client.sessionId)) {
        this.sendErrorToClient(
          client.sessionId,
          "HOST_ONLY",
          "Solo el anfitrión puede elegir el juego.",
        );
        return;
      }

      if (this.state.phase !== "lobby") {
        this.sendErrorToClient(
          client.sessionId,
          "INVALID_PHASE",
          "Solo puedes cambiar de juego en la sala de espera.",
        );
        return;
      }

      const gameId = typeof message?.gameId === "string" ? message.gameId : "";
      const catalogEntry = getGameCatalogEntry(gameId);
      if (!catalogEntry) {
        this.sendErrorToClient(
          client.sessionId,
          "UNKNOWN_GAME",
          "El juego seleccionado no existe.",
        );
        return;
      }

      if (!catalogEntry.enabled) {
        this.sendErrorToClient(
          client.sessionId,
          "GAME_DISABLED",
          "Este juego estará disponible próximamente.",
        );
        return;
      }

      this.state.selectedGameId = gameId;
      if (this.activeGame.id !== gameId) {
        this.activeGame = createGameModule(gameId);
        this.activeGame.initialize(this.gameContext);
      }
    });

    this.onMessage("start_game", (client) => {
      if (!this.isHost(client.sessionId)) {
        this.sendErrorToClient(
          client.sessionId,
          "HOST_ONLY",
          "Solo el anfitrión puede comenzar la partida.",
        );
        return;
      }

      if (this.state.phase !== "lobby") {
        this.sendErrorToClient(
          client.sessionId,
          "INVALID_PHASE",
          "La partida ya fue iniciada.",
        );
        return;
      }

      const connectedCount = this.getConnectedPlayers().length;
      if (connectedCount < this.activeGame.minPlayers) {
        this.sendErrorToClient(
          client.sessionId,
          "MIN_PLAYERS_REQUIRED",
          `Se necesitan al menos ${this.activeGame.minPlayers} jugadores conectados para empezar.`,
        );
        return;
      }

      this.activeGame.enterConfig(this.gameContext);
    });

    this.onMessage("return_to_lobby", (client) => {
      if (!this.isHost(client.sessionId)) {
        this.sendErrorToClient(
          client.sessionId,
          "HOST_ONLY",
          "Solo el anfitrión puede volver a la sala de espera.",
        );
        return;
      }

      this.activeGame.resetToLobby(this.gameContext);
    });

    this.onMessage("new_round", (client) => {
      if (!this.isHost(client.sessionId)) {
        this.sendErrorToClient(
          client.sessionId,
          "HOST_ONLY",
          "Solo el anfitrión puede iniciar una nueva ronda.",
        );
        return;
      }

      if (this.state.phase !== "results") {
        this.sendErrorToClient(
          client.sessionId,
          "INVALID_PHASE",
          "Solo puedes iniciar una nueva ronda desde la pantalla de resultados.",
        );
        return;
      }

      this.activeGame.startRound(this.gameContext);
    });

    this.onMessage("open_config", (client) => {
      if (!this.isHost(client.sessionId)) {
        this.sendErrorToClient(
          client.sessionId,
          "HOST_ONLY",
          "Solo el anfitrión puede abrir la configuración.",
        );
        return;
      }

      if (this.state.phase !== "results") {
        this.sendErrorToClient(
          client.sessionId,
          "INVALID_PHASE",
          "Solo puedes cambiar la configuración al terminar una ronda.",
        );
        return;
      }

      this.activeGame.enterConfig(this.gameContext);
    });

    this.onMessage("request_private_state", (client) => {
      this.activeGame.syncPrivateStateForPlayer(this.gameContext, client.sessionId);
    });

    this.onMessage(
      "game_action",
      (client, message: { action?: unknown; payload?: unknown } = {}) => {
        const action = typeof message?.action === "string" ? message.action : "";
        const payload =
          message?.payload && typeof message.payload === "object" && !Array.isArray(message.payload)
            ? (message.payload as Record<string, unknown>)
            : {};

        if (!action) {
          this.sendErrorToClient(
            client.sessionId,
            "INVALID_ACTION",
            "Acción de juego inválida.",
          );
          return;
        }

        this.activeGame.handleAction(
          this.gameContext,
          client.sessionId,
          action,
          payload,
        );
      },
    );
  }

  private createGameContext(): GameRoomContext {
    return {
      state: this.state,
      random: () => this.randomFn(),
      setPhase: (phase: RoomPhase) => {
        this.state.phase = phase;
      },
      getPlayer: (sessionId: string) => this.state.players.get(sessionId),
      getConnectedPlayers: () => this.getConnectedPlayers(),
      isPlayerConnected: (sessionId: string) =>
        Boolean(this.state.players.get(sessionId)?.connected),
      isHost: (sessionId: string) => this.isHost(sessionId),
      awardPoints: (sessionId: string, delta: number) => {
        const player = this.state.players.get(sessionId);
        if (player) {
          player.score += delta;
        }
      },
      sendPrivateState: (sessionId: string, payload: Record<string, unknown>) => {
        const targetClient = this.clients.get(sessionId);
        if (targetClient) {
          targetClient.send("private_state", payload);
        }
      },
      sendError: (sessionId: string, code: string, message: string) => {
        this.sendErrorToClient(sessionId, code, message);
      },
    };
  }

  private isHost(sessionId: string): boolean {
    return this.state.hostSessionId === sessionId;
  }

  private getConnectedPlayers(): PlayerState[] {
    const result: PlayerState[] = [];
    for (const player of this.state.players.values()) {
      if (player.connected) {
        result.push(player);
      }
    }
    return result;
  }

  private selectNextHostSessionId(): string {
    const remaining = Array.from(this.state.players.values());
    if (remaining.length === 0) {
      return "";
    }

    const connected = remaining
      .filter((player) => player.connected)
      .sort((a, b) => a.joinOrder - b.joinOrder);
    if (connected.length > 0) {
      return connected[0].sessionId;
    }

    remaining.sort((a, b) => a.joinOrder - b.joinOrder);
    return remaining[0].sessionId;
  }

  private sendErrorToClient(sessionId: string, code: string, message: string): void {
    const targetClient = this.clients.get(sessionId);
    if (targetClient) {
      targetClient.send("error", { code, message });
    }
  }
}
