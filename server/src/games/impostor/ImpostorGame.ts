import { removeFromList } from "../shared/utils.js";
import type { GameModule, GameRoomContext } from "../types.js";
import { type ImpostorPrivateState, ImpostorRuntime } from "./ImpostorRuntime.js";
import {
  handleStartRoundAction,
  handleUpdateConfig,
  initializeCategories,
} from "./phases/configPhase.js";
import { handleGuessSecret, handleSkipGuess } from "./phases/guessPhase.js";
import { finishRound } from "./phases/resultsPhase.js";
import {
  handleRemoveEntry,
  handleSubmitEntry,
  maybeStartTurns,
  startSubmissionPhase,
} from "./phases/submissionPhase.js";
import {
  advanceTurnPointer,
  handleNextTurn,
  handleRequestVote,
  refreshVoteRequestMetrics,
  resumeTurnsAfterVote,
  shouldStartVotingFromQuorum,
  syncTurnSchema,
} from "./phases/turnsPhase.js";
import {
  handleCastVote,
  maybeResolveVote,
  startVoting,
  syncVoteSchemaState,
} from "./phases/votingPhase.js";
import {
  MAX_ENTRIES_PER_PLAYER,
  MAX_ENTRY_LENGTH,
  MAX_ENTRY_WORDS,
  type PoolEntry,
  selectSecretForImpostor,
} from "./secretSelection.js";

export {
  MAX_ENTRIES_PER_PLAYER,
  MAX_ENTRY_LENGTH,
  MAX_ENTRY_WORDS,
  type ImpostorPrivateState,
  type PoolEntry,
  selectSecretForImpostor,
};

export class ImpostorGame implements GameModule {
  readonly id = "impostor";
  readonly minPlayers = 3;

  private readonly runtime = new ImpostorRuntime();

  initialize(ctx: GameRoomContext): void {
    initializeCategories(ctx);
  }

  enterConfig(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.impostor.resetRound();
    ctx.state.impostor.subPhase = "idle";
    ctx.setPhase("config");
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  resetToLobby(ctx: GameRoomContext): void {
    this.runtime.clear();
    ctx.state.impostor.resetRound();
    ctx.state.impostor.subPhase = "idle";
    ctx.setPhase("lobby");
    this.runtime.syncPrivateStateToAllConnected(ctx);
  }

  startRound(ctx: GameRoomContext): void {
    startSubmissionPhase(ctx, this.runtime, this.minPlayers);
  }

  handleAction(
    ctx: GameRoomContext,
    sessionId: string,
    action: string,
    payload: Record<string, unknown>,
  ): void {
    switch (action) {
      case "update_config":
        handleUpdateConfig(ctx, sessionId, payload);
        return;
      case "start_round":
        handleStartRoundAction(ctx, sessionId, () => this.startRound(ctx));
        return;
      case "submit_entry":
        handleSubmitEntry(ctx, this.runtime, sessionId, payload);
        return;
      case "remove_entry":
        handleRemoveEntry(ctx, this.runtime, sessionId, payload);
        return;
      case "next_turn":
        handleNextTurn(ctx, this.runtime, sessionId);
        return;
      case "request_vote":
        handleRequestVote(ctx, this.runtime, sessionId, payload, () =>
          this.triggerInitialVote(ctx),
        );
        return;
      case "cast_vote":
        handleCastVote(ctx, this.runtime, sessionId, payload);
        return;
      case "guess_secret":
        handleGuessSecret(ctx, this.runtime, sessionId, payload);
        return;
      case "skip_guess":
        handleSkipGuess(ctx, this.runtime, sessionId);
        return;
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
    const subPhase = ctx.state.impostor.subPhase;

    if (subPhase === "submission") {
      maybeStartTurns(ctx, this.runtime);
      return;
    }

    if (subPhase === "turns") {
      if (this.runtime.turnRotation.isCurrent(sessionId)) {
        advanceTurnPointer(ctx, this.runtime);
      }
      if (shouldStartVotingFromQuorum(ctx, this.runtime)) {
        this.triggerInitialVote(ctx);
      }
      return;
    }

    if (subPhase === "voting" || subPhase === "revote") {
      maybeResolveVote(ctx, this.runtime);
    }
  }

  onPlayerReconnected(ctx: GameRoomContext, sessionId: string): void {
    this.runtime.syncPrivateStateForPlayer(ctx, sessionId);

    if (ctx.state.impostor.subPhase === "turns") {
      if (
        this.runtime.turnRotation.claimIfEmpty(sessionId, (id) =>
          this.runtime.isActivePlayer(ctx, id),
        )
      ) {
        syncTurnSchema(ctx, this.runtime);
      }
      refreshVoteRequestMetrics(ctx, this.runtime);
    }
  }

  onPlayerLeft(ctx: GameRoomContext, sessionId: string): void {
    const subPhase = ctx.state.impostor.subPhase;
    if (subPhase === "idle" || subPhase === "results") {
      return;
    }

    this.cleanupDepartedPlayer(ctx, sessionId);

    if (subPhase === "submission") {
      this.handleDepartureInSubmission(ctx);
      return;
    }

    if (subPhase === "impostor_guess") {
      if (sessionId === this.runtime.impostorSessionId) {
        finishRound(ctx, this.runtime, {
          winner: "crew",
          reason:
            "El impostor abandonó la partida antes de adivinar. ¡Ganan los inocentes!",
        });
      }
      return;
    }

    this.handleDepartureInActivePlay(ctx, sessionId, subPhase);
  }

  private triggerInitialVote(ctx: GameRoomContext): void {
    startVoting(ctx, this.runtime, 1, this.runtime.getActivePlayerIds(ctx));
  }

  private cleanupDepartedPlayer(ctx: GameRoomContext, sessionId: string): void {
    const impostor = ctx.state.impostor;
    removeFromList(impostor.roundPlayerIds, sessionId);
    removeFromList(impostor.ejectedPlayerIds, sessionId);
    impostor.submittedCounts.delete(sessionId);

    this.runtime.turnRotation.removePlayer(sessionId);
    this.runtime.voteQuorum.remove(sessionId);
    this.runtime.voteSession.removeParticipant(sessionId);
    if (this.runtime.voteSession.isActive) {
      syncVoteSchemaState(ctx, this.runtime);
    }
  }

  private handleDepartureInSubmission(ctx: GameRoomContext): void {
    if (ctx.state.impostor.roundPlayerIds.length < this.minPlayers) {
      finishRound(ctx, this.runtime, {
        winner: "cancelled",
        reason:
          "Un jugador abandonó la sala y no quedan suficientes jugadores para continuar.",
      });
      return;
    }
    maybeStartTurns(ctx, this.runtime);
  }

  private handleDepartureInActivePlay(
    ctx: GameRoomContext,
    sessionId: string,
    subPhase: string,
  ): void {
    const impostor = ctx.state.impostor;
    if (sessionId === this.runtime.impostorSessionId) {
      finishRound(ctx, this.runtime, {
        winner: "crew",
        reason: "El impostor abandonó la partida. ¡Ganan los inocentes!",
      });
      return;
    }

    if (this.runtime.getRemainingCrewCount(ctx) <= impostor.config.impostorWinRemainingCrew) {
      finishRound(ctx, this.runtime, {
        winner: "impostor",
        reason: "Quedaron muy pocos inocentes en la partida. ¡Gana el impostor!",
      });
      return;
    }

    if (subPhase === "turns") {
      if (this.runtime.turnRotation.isCurrent(sessionId)) {
        advanceTurnPointer(ctx, this.runtime);
      }
      if (shouldStartVotingFromQuorum(ctx, this.runtime)) {
        this.triggerInitialVote(ctx);
      }
      return;
    }

    if (subPhase === "voting" || subPhase === "revote") {
      if (impostor.voteCandidateIds.length < 2) {
        resumeTurnsAfterVote(ctx, this.runtime);
        return;
      }
      maybeResolveVote(ctx, this.runtime);
    }
  }
}
