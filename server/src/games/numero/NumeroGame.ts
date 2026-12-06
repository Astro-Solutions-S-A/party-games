import type { GameModule, GameRoomContext } from "../types.js";
import { NumeroRuntime } from "./NumeroRuntime.js";
import {
  maybeStartPlay,
  handleRemoveQuestion,
  handleSubmitNumber,
  handleSubmitQuestions,
  removePlayerFromAssignment,
  startAssignmentPhase,
} from "./phases/assignmentPhase.js";
import { handleUpdateConfig, initializeThemes } from "./phases/configPhase.js";
import {
  advanceTurn,
  evaluateNextQuorum,
  handleAsked,
  handleConfirmNext,
  endGrace,
  handleGuess,
  startGrace,
} from "./phases/playPhase.js";
import { finishGame } from "./phases/resultsPhase.js";

export class NumeroGame implements GameModule {
  readonly id = "el-numero";
  readonly minPlayers = 3;

  private readonly runtime = new NumeroRuntime();

  initialize(ctx: GameRoomContext): void {
    initializeThemes(ctx);
  }

  enterConfig(ctx: GameRoomContext): void {
    this.reset(ctx, "config");
  }

  resetToLobby(ctx: GameRoomContext): void {
    this.reset(ctx, "lobby");
  }

  /** Opt-in: late joiners become spectators until the next match (ADR-012). */
  allowJoinDuringMatch(): boolean {
    return true;
  }

  onDispose(): void {
    this.runtime.clearTimer();
  }

  startRound(ctx: GameRoomContext): void {
    startAssignmentPhase(ctx, this.runtime, this.minPlayers);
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
      case "submit_number":
        return handleSubmitNumber(ctx, rt, sessionId, payload);
      case "submit_questions":
        return handleSubmitQuestions(ctx, rt, sessionId, payload);
      case "remove_question":
        return handleRemoveQuestion(ctx, rt, sessionId, payload);
      case "ask_done":
        return handleAsked(ctx, rt, sessionId);
      case "confirm_next":
        return handleConfirmNext(ctx, rt, sessionId);
      case "guess":
        return handleGuess(ctx, rt, sessionId, payload);
      default:
        ctx.sendError(sessionId, "UNKNOWN_ACTION", "Acción de juego no reconocida.");
    }
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    return this.runtime.getPrivateState(ctx, sessionId);
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  onPlayerDropped(ctx: GameRoomContext, sessionId: string): void {
    const numero = ctx.state.numero;
    if (numero.subPhase === "assignment") {
      maybeStartPlay(ctx, this.runtime);
    } else if (numero.subPhase === "playing") {
      if (numero.currentTurnSessionId === sessionId) {
        startGrace(ctx, this.runtime);
        this.runtime.syncPrivateStateToAllConnected(ctx);
      } else {
        evaluateNextQuorum(ctx, this.runtime);
        this.runtime.syncPrivateStateToAllConnected(ctx);
      }
    }
  }

  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void {
    const numero = ctx.state.numero;
    if (numero.subPhase === "playing") {
      if (numero.currentTurnSessionId === "") {
        advanceTurn(ctx, this.runtime, false);
      } else if (numero.currentTurnSessionId === sessionId) {
        endGrace(ctx, this.runtime);
      } else {
        evaluateNextQuorum(ctx, this.runtime);
      }
    }
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void {
    const numero = ctx.state.numero;
    if (!this.runtime.isParticipant(ctx, sessionId)) {
      return;
    }
    if (numero.subPhase === "assignment") {
      this.leaveDuringAssignment(ctx, sessionId);
    } else if (numero.subPhase === "playing") {
      this.leaveDuringPlay(ctx, sessionId);
    }
  }

  private reset(ctx: GameRoomContext, phase: "config" | "lobby"): void {
    this.runtime.clear();
    ctx.state.numero.resetRound();
    ctx.setPhase(phase);
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  private handleStart(ctx: GameRoomContext, sessionId: string): void {
    if (!ctx.isHost(sessionId)) {
      ctx.sendError(sessionId, "HOST_ONLY", "Solo el anfitrión puede iniciar la partida.");
    } else if (ctx.state.phase !== "config") {
      ctx.sendError(sessionId, "INVALID_PHASE", "La partida solo puede iniciarse desde la configuración.");
    } else {
      this.startRound(ctx);
    }
  }

  private leaveDuringAssignment(ctx: GameRoomContext, sessionId: string): void {
    if (ctx.state.numero.playerIds.length - 1 < this.minPlayers) {
      ctx.state.numero.playerIds.splice(ctx.state.numero.playerIds.indexOf(sessionId), 1);
      finishGame(ctx, this.runtime, "not_enough_players");
      return;
    }
    removePlayerFromAssignment(ctx, this.runtime, sessionId);
    maybeStartPlay(ctx, this.runtime);
  }

  private leaveDuringPlay(ctx: GameRoomContext, sessionId: string): void {
    const numero = ctx.state.numero;
    const wasCurrent = numero.currentTurnSessionId === sessionId;
    numero.playerIds.splice(numero.playerIds.indexOf(sessionId), 1);
    const retiredIdx = numero.retiredIds.indexOf(sessionId);
    if (retiredIdx !== -1) numero.retiredIds.splice(retiredIdx, 1);
    numero.attempts.delete(sessionId);
    this.runtime.numbers.delete(sessionId);
    this.runtime.nextQuorum.remove(sessionId);
    this.runtime.playedThisRound.delete(sessionId);

    const remaining = this.runtime.getPlayerIds(ctx);
    if (remaining.length < 2) {
      finishGame(ctx, this.runtime, "not_enough_players");
      return;
    }
    if (remaining.every((id) => this.runtime.isRetired(ctx, id))) {
      finishGame(ctx, this.runtime, "all_guessed");
      return;
    }
    if (wasCurrent) {
      advanceTurn(ctx, this.runtime, false, this.runtime.turnTimer.remainingWindowMs(numero));
    } else {
      evaluateNextQuorum(ctx, this.runtime);
      this.runtime.syncPrivateStateToAllConnected(ctx);
    }
    this.runtime.turnRotation.removePlayer(sessionId);
  }
}
