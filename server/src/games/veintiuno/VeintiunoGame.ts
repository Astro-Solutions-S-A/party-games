import { removeFromList } from "../shared/utils.js";
import type { GameModule, GameRoomContext } from "../types.js";
import { handleUpdateConfig } from "./phases/configPhase.js";
import {
  advanceRound,
  handleDrawCard,
  handleStand,
  maybeEndDrawing,
  startMatch,
} from "./phases/drawingPhase.js";
import { finishMatch } from "./phases/resultsPhase.js";
import { handleCastVote, recheckVote } from "./phases/votingPhase.js";
import { VeintiunoRuntime } from "./VeintiunoRuntime.js";

export class VeintiunoGame implements GameModule {
  readonly id = "veintiuno";
  readonly minPlayers = 3;

  private readonly runtime = new VeintiunoRuntime();

  initialize(_ctx: GameRoomContext): void {
    // Default config values are initialized directly on VeintiunoConfig.
  }

  enterConfig(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.veintiuno.resetRound();
    ctx.state.veintiuno.subPhase = "config";
    ctx.setPhase("config");
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  resetToLobby(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.veintiuno.resetRound();
    ctx.setPhase("lobby");
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  /** Opt-in: mid-match joiners become spectators until the next match (ADR-014). */
  allowJoinDuringMatch(): boolean {
    return true;
  }

  onDispose(): void {
    this.runtime.clearTimer();
  }

  startRound(ctx: GameRoomContext): void {
    startMatch(ctx, this.runtime, this.minPlayers);
  }

  handleAction(
    ctx: GameRoomContext,
    sessionId: string,
    action: string,
    payload: Record<string, unknown>,
  ): void {
    const rt = this.runtime;
    switch (action) {
      case "update_config":
        return handleUpdateConfig(ctx, sessionId, payload);
      case "start_round":
        return this.handleStart(ctx, sessionId);
      case "draw_card":
        return handleDrawCard(ctx, rt, sessionId, payload);
      case "stand":
        return handleStand(ctx, rt, sessionId);
      case "cast_vote":
        return handleCastVote(ctx, rt, sessionId, payload, () => advanceRound(ctx, rt));
      default:
        ctx.sendError(sessionId, "UNKNOWN_ACTION", "Acción de juego no reconocida.");
    }
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    return this.runtime.getPrivateState(ctx, sessionId) as unknown as Record<string, unknown>;
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  onPlayerJoined(ctx: GameRoomContext, sessionId: string): void {
    const state = ctx.state.veintiuno;
    if (
      this.runtime.isActiveMatchSubPhase(state.subPhase) &&
      !this.runtime.isParticipant(ctx, sessionId) &&
      !state.spectatorIds.includes(sessionId)
    ) {
      state.spectatorIds.push(sessionId);
    }
  }

  onPlayerDropped(ctx: GameRoomContext, sessionId: string): void {
    if (this.runtime.isParticipant(ctx, sessionId)) {
      this.recheckQuorums(ctx);
    }
  }

  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void {
    if (this.runtime.isParticipant(ctx, sessionId)) {
      this.recheckQuorums(ctx);
    }
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  /** A leaver keeps the hand already dealt for this round but is not dealt again. */
  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void {
    const state = ctx.state.veintiuno;
    if (removeFromList(state.spectatorIds, sessionId)) {
      return;
    }
    if (!removeFromList(state.playerIds, sessionId)) {
      return;
    }
    if (!this.runtime.isActiveMatchSubPhase(state.subPhase)) {
      return;
    }
    if (state.playerIds.length < 2) {
      finishMatch(ctx, this.runtime, "not_enough_players");
      return;
    }
    this.recheckQuorums(ctx);
  }

  /** Re-evaluates 'all stood' and 'all voted', which count connected players only. */
  private recheckQuorums(ctx: GameRoomContext): void {
    maybeEndDrawing(ctx, this.runtime);
    recheckVote(ctx, this.runtime, () => advanceRound(ctx, this.runtime));
  }

  private handleStart(ctx: GameRoomContext, sessionId: string): void {
    if (!ctx.isHost(sessionId)) {
      ctx.sendError(sessionId, "HOST_ONLY", "Solo el anfitrión puede iniciar la partida.");
      return;
    }
    if (ctx.state.phase !== "config") {
      ctx.sendError(
        sessionId,
        "INVALID_PHASE",
        "La partida solo puede iniciarse desde la configuración.",
      );
      return;
    }
    this.startRound(ctx);
  }
}
