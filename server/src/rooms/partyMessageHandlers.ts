import type { Client } from "@colyseus/core";
import { createGameModule, getGameCatalogEntry } from "../games/catalog.js";
import type { GameModule, GameRoomContext } from "../games/types.js";
import type { PartyRoomState, PlayerState, RoomPhase } from "../state/PartyRoomState.js";

export interface PartyRoomMessageDeps {
  readonly state: PartyRoomState;
  readonly gameContext: GameRoomContext;
  getActiveGame(): GameModule;
  setActiveGame(game: GameModule): void;
  isHost(sessionId: string): boolean;
  getConnectedPlayers(): PlayerState[];
  sendError(sessionId: string, code: string, message: string): void;
  broadcastNotice(code: string, message: string): void;
}

export interface MessageRegistrar {
  onMessage(
    type: string,
    callback: (client: Client, message?: Record<string, unknown>) => void,
  ): void;
}

function requireHost(
  deps: PartyRoomMessageDeps,
  client: Client,
  errorMessage: string,
): boolean {
  if (!deps.isHost(client.sessionId)) {
    deps.sendError(client.sessionId, "HOST_ONLY", errorMessage);
    return false;
  }
  return true;
}

function requirePhase(
  deps: PartyRoomMessageDeps,
  client: Client,
  expected: RoomPhase,
  errorMessage: string,
): boolean {
  if (deps.state.phase !== expected) {
    deps.sendError(client.sessionId, "INVALID_PHASE", errorMessage);
    return false;
  }
  return true;
}

export function handleSelectGame(
  deps: PartyRoomMessageDeps,
  client: Client,
  message: Record<string, unknown>,
): void {
  if (!requireHost(deps, client, "Solo el anfitrión puede elegir el juego.")) {
    return;
  }
  if (
    !requirePhase(
      deps,
      client,
      "lobby",
      "Solo puedes cambiar de juego en la sala de espera.",
    )
  ) {
    return;
  }

  const gameId = typeof message.gameId === "string" ? message.gameId : "";
  const catalogEntry = getGameCatalogEntry(gameId);
  if (!catalogEntry) {
    deps.sendError(client.sessionId, "UNKNOWN_GAME", "El juego seleccionado no existe.");
    return;
  }
  if (!catalogEntry.enabled) {
    deps.sendError(
      client.sessionId,
      "GAME_DISABLED",
      "Este juego estará disponible próximamente.",
    );
    return;
  }

  deps.state.selectedGameId = gameId;
  if (deps.getActiveGame().id !== gameId) {
    const nextGame = createGameModule(gameId);
    deps.setActiveGame(nextGame);
    nextGame.initialize(deps.gameContext);
  }
}

export function handleStartGame(deps: PartyRoomMessageDeps, client: Client): void {
  if (!requireHost(deps, client, "Solo el anfitrión puede comenzar la partida.")) {
    return;
  }
  if (!requirePhase(deps, client, "lobby", "La partida ya fue iniciada.")) {
    return;
  }

  const activeGame = deps.getActiveGame();
  if (deps.getConnectedPlayers().length < activeGame.minPlayers) {
    deps.sendError(
      client.sessionId,
      "MIN_PLAYERS_REQUIRED",
      `Se necesitan al menos ${activeGame.minPlayers} jugadores conectados para empezar.`,
    );
    return;
  }

  activeGame.enterConfig(deps.gameContext);
}

export const SCORES_RESET_NOTICE = "El anfitrión reinició los puntajes";

export function handleResetScores(deps: PartyRoomMessageDeps, client: Client): void {
  if (!requireHost(deps, client, "Solo el anfitrión puede reiniciar los puntajes.")) {
    return;
  }
  if (
    !requirePhase(
      deps,
      client,
      "lobby",
      "Solo puedes reiniciar los puntajes en la sala de espera.",
    )
  ) {
    return;
  }
  for (const player of deps.state.players.values()) {
    player.score = 0;
  }
  deps.broadcastNotice("SCORES_RESET", SCORES_RESET_NOTICE);
}

export function handleReturnToLobby(deps: PartyRoomMessageDeps, client: Client): void {
  if (
    !requireHost(deps, client, "Solo el anfitrión puede volver a la sala de espera.")
  ) {
    return;
  }
  deps.getActiveGame().resetToLobby(deps.gameContext);
}

export function handleNewRound(deps: PartyRoomMessageDeps, client: Client): void {
  if (!requireHost(deps, client, "Solo el anfitrión puede iniciar una nueva partida.")) {
    return;
  }
  if (
    !requirePhase(
      deps,
      client,
      "results",
      "Solo puedes iniciar una nueva partida desde la pantalla de resultados.",
    )
  ) {
    return;
  }
  deps.getActiveGame().startRound(deps.gameContext);
}

export function handleOpenConfig(deps: PartyRoomMessageDeps, client: Client): void {
  if (!requireHost(deps, client, "Solo el anfitrión puede abrir la configuración.")) {
    return;
  }
  if (
    !requirePhase(
      deps,
      client,
      "results",
      "Solo puedes cambiar la configuración al terminar una ronda.",
    )
  ) {
    return;
  }
  deps.getActiveGame().enterConfig(deps.gameContext);
}

export function handleRequestPrivateState(
  deps: PartyRoomMessageDeps,
  client: Client,
): void {
  deps.getActiveGame().syncPrivateStateForPlayer(deps.gameContext, client.sessionId);
}

export function handleGameAction(
  deps: PartyRoomMessageDeps,
  client: Client,
  message: Record<string, unknown>,
): void {
  const action = typeof message.action === "string" ? message.action : "";
  const payload =
    message.payload &&
    typeof message.payload === "object" &&
    !Array.isArray(message.payload)
      ? (message.payload as Record<string, unknown>)
      : {};

  if (!action) {
    deps.sendError(client.sessionId, "INVALID_ACTION", "Acción de juego inválida.");
    return;
  }

  deps.getActiveGame().handleAction(deps.gameContext, client.sessionId, action, payload);
}

export function registerPartyMessageHandlers(
  registrar: MessageRegistrar,
  deps: PartyRoomMessageDeps,
): void {
  registrar.onMessage("select_game", (client, msg = {}) =>
    handleSelectGame(deps, client, msg),
  );
  registrar.onMessage("start_game", (client) => handleStartGame(deps, client));
  registrar.onMessage("reset_scores", (client) => handleResetScores(deps, client));
  registrar.onMessage("return_to_lobby", (client) => handleReturnToLobby(deps, client));
  registrar.onMessage("new_round", (client) => handleNewRound(deps, client));
  registrar.onMessage("open_config", (client) => handleOpenConfig(deps, client));
  registrar.onMessage("request_private_state", (client) =>
    handleRequestPrivateState(deps, client),
  );
  registrar.onMessage("game_action", (client, msg = {}) =>
    handleGameAction(deps, client, msg),
  );
}
