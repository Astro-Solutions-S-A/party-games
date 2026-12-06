import { removeFromList } from "../shared/utils.js";
import type { GameModule, GameRoomContext } from "../types.js";
import { OndaRuntime } from "./OndaRuntime.js";
import { handleUpdateConfig } from "./phases/configPhase.js";
import {
  handleLockGuess,
  maybeRevealTurn,
  refreshEligibleGuesserCount,
} from "./phases/guessPhase.js";
import { finishMatch } from "./phases/resultsPhase.js";
import {
  CLUE_PHASE_SECONDS,
  advanceTurn,
  endClueGiverGrace,
  handleRedrawSpectrum,
  handleStartGuessing,
  startClueGiverGrace,
  startMatch,
} from "./phases/turnPhase.js";

export { CLUE_PHASE_SECONDS };

export class OndaGame implements GameModule {
  readonly id = "la-onda";
  readonly minPlayers = 3;

  private readonly runtime = new OndaRuntime();

  initialize(_ctx: GameRoomContext): void {
    // Default config values are initialized directly on OndaConfig.
  }

  enterConfig(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.onda.resetRound();
    ctx.state.onda.subPhase = "config";
    ctx.setPhase("config");
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  resetToLobby(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.onda.resetRound();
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
      case "redraw_spectrum":
        return handleRedrawSpectrum(ctx, rt, sessionId);
      case "start_guessing":
        return handleStartGuessing(ctx, rt, sessionId);
      case "lock_guess":
        return handleLockGuess(ctx, rt, sessionId, payload, () =>
          advanceTurn(ctx, rt, false),
        );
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
    const onda = ctx.state.onda;
    if (
      this.runtime.isActiveMatchSubPhase(onda.subPhase) &&
      !this.runtime.isParticipant(ctx, sessionId) &&
      !onda.spectatorIds.includes(sessionId)
    ) {
      onda.spectatorIds.push(sessionId);
    }
  }

  onPlayerDropped(ctx: GameRoomContext, sessionId: string): void {
    const onda = ctx.state.onda;
    if (!this.runtime.isParticipant(ctx, sessionId)) {
      return;
    }
    if (onda.subPhase === "clue" || onda.subPhase === "guessing") {
      if (onda.clueGiverSessionId === sessionId) {
        startClueGiverGrace(ctx, this.runtime);
        return;
      }
      refreshEligibleGuesserCount(ctx, this.runtime);
      if (onda.subPhase === "guessing") {
        maybeRevealTurn(ctx, this.runtime, () => advanceTurn(ctx, this.runtime, false));
      }
    }
  }

  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void {
    const onda = ctx.state.onda;
    if (
      this.runtime.isParticipant(ctx, sessionId) &&
      (onda.subPhase === "clue" || onda.subPhase === "guessing")
    ) {
      if (onda.clueGiverSessionId === "") {
        advanceTurn(ctx, this.runtime, false);
        return;
      }
      if (onda.clueGiverSessionId === sessionId) {
        endClueGiverGrace(ctx, this.runtime);
      } else {
        refreshEligibleGuesserCount(ctx, this.runtime);
      }
    }
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void {
    const onda = ctx.state.onda;
    if (removeFromList(onda.spectatorIds, sessionId)) {
      return;
    }
    if (!this.runtime.isParticipant(ctx, sessionId)) {
      return;
    }

    const wasClueGiver = onda.clueGiverSessionId === sessionId;
    removeFromList(onda.playerIds, sessionId);
    removeFromList(onda.lockedGuesserIds, sessionId);
    this.runtime.lockedGuesses.delete(sessionId);
    this.runtime.playedInRound.delete(sessionId);

    if (!this.runtime.isActiveMatchSubPhase(onda.subPhase)) {
      this.runtime.turnRotation.removePlayer(sessionId);
      return;
    }
    if (onda.playerIds.length < 2) {
      this.runtime.turnRotation.removePlayer(sessionId);
      finishMatch(ctx, this.runtime, "not_enough_players");
      return;
    }
    if (onda.subPhase === "clue" || onda.subPhase === "guessing") {
      if (wasClueGiver) {
        advanceTurn(ctx, this.runtime, false);
      } else {
        refreshEligibleGuesserCount(ctx, this.runtime);
        if (onda.subPhase === "guessing") {
          maybeRevealTurn(ctx, this.runtime, () => advanceTurn(ctx, this.runtime, false));
        }
      }
    }
    this.runtime.turnRotation.removePlayer(sessionId);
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
