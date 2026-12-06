import type { PartyRoomState, PlayerState, RoomPhase } from "../state/PartyRoomState.js";

export interface GameCatalogMetadata {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly badge: string;
  readonly minPlayers: number;
}

export interface ErrorPayload {
  code: string;
  message: string;
}

/**
 * Abstraction provided by PartyRoom to any pluggable GameModule.
 * Keeps games decoupled from Colyseus Room internals and trivial to unit-test.
 */
export interface GameRoomContext {
  readonly state: PartyRoomState;
  readonly random: () => number;

  setPhase(phase: RoomPhase): void;
  getPlayer(sessionId: string): PlayerState | undefined;
  getConnectedPlayers(): PlayerState[];
  isPlayerConnected(sessionId: string): boolean;
  isHost(sessionId: string): boolean;

  awardPoints(sessionId: string, delta: number): void;
  sendPrivateState(sessionId: string, payload: Record<string, unknown>): void;
  sendError(sessionId: string, code: string, message: string): void;
}

/**
 * Pluggable game module contract implemented by Impostor and future games
 * ('El número', 'La Onda').
 */
export interface GameModule {
  readonly id: string;
  readonly minPlayers: number;

  /** Called once when the module is attached to a room. */
  initialize(ctx: GameRoomContext): void;

  /** Called when host transitions from lobby -> config (or results -> config). */
  enterConfig(ctx: GameRoomContext): void;

  /** Called when starting a new round (from config or results). */
  startRound(ctx: GameRoomContext): void;

  /** Called when returning to lobby; clears round state while preserving scores. */
  resetToLobby(ctx: GameRoomContext): void;

  /** Optional opt-in: accept new joins while a match is running (they must be handled as spectators). */
  allowJoinDuringMatch?(): boolean;

  /** Optional: called when the room is disposed (e.g. to clear timers). */
  onDispose?(): void;

  /** Handles game-specific client actions routed via "game_action". */
  handleAction(
    ctx: GameRoomContext,
    sessionId: string,
    action: string,
    payload: Record<string, unknown>,
  ): void;

  /** Computes the filtered private view for a single player (must never leak secrets). */
  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown>;

  /** Pushes the current private view to a specific connected player. */
  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void;

  /** Optional: called when a new player joins the room (e.g. mid-match spectator tracking). */
  onPlayerJoined?(ctx: GameRoomContext, sessionId: string): void;

  /** Lifecycle hooks so games can re-evaluate turns, quorums, and win conditions. */
  onPlayerDropped(ctx: GameRoomContext, sessionId: string): void;
  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void;
  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void;
}
