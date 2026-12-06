import { QuorumTracker } from "../shared/QuorumTracker.js";
import { TurnRotation } from "../shared/TurnRotation.js";
import { TurnTimer } from "../shared/TurnTimer.js";
import type { GameRoomContext } from "../types.js";

export interface AssignedNumber {
  value: number;
  /** Session id of the assigner, "" when the server generated the number. */
  assignerId: string;
}

export interface PoolQuestion {
  authorSessionId: string;
  text: string;
}

/** Per-player points breakdown for the results screen. */
export interface PointsBreakdown {
  base: number;
  bonus: number;
  /** Non-negative amount subtracted for wrong guesses. */
  penalty: number;
  /** 1-based round of the correct guess, 0 when none. */
  roundGuessed: number;
}

export const SERVER_ASSIGNER_NAME = "Servidor";

/**
 * Server-only state of an 'El número' match. NEVER synced through the schema:
 * the numbers must not reach their owners until the results screen.
 */
export class NumeroRuntime {
  /** assigner -> target (derangement). */
  assignments = new Map<string, string>();
  /** target -> number assigned to them. */
  readonly numbers = new Map<string, AssignedNumber>();
  questions: PoolQuestion[] = [];
  suggestions: string[] = [];
  readonly names = new Map<string, string>();
  readonly matchPoints = new Map<string, number>();
  readonly breakdown = new Map<string, PointsBreakdown>();
  readonly turnRotation = new TurnRotation();
  readonly nextQuorum = new QuorumTracker();
  readonly playedThisRound = new Set<string>();
  readonly turnTimer = new TurnTimer();

  clearGrace(): void {
    this.turnTimer.endGrace();
  }

  clearTimer(): void {
    this.turnTimer.clear();
  }

  clear(): void {
    this.clearTimer();
    this.assignments = new Map();
    this.numbers.clear();
    this.questions = [];
    this.suggestions = [];
    this.names.clear();
    this.matchPoints.clear();
    this.breakdown.clear();
    this.turnRotation.reset();
    this.nextQuorum.clear();
    this.playedThisRound.clear();
  }

  getName(ctx: GameRoomContext, sessionId: string): string {
    return ctx.getPlayer(sessionId)?.name ?? this.names.get(sessionId) ?? "Jugador";
  }

  getPlayerIds(ctx: GameRoomContext): string[] {
    return Array.from(ctx.state.numero.playerIds);
  }

  isParticipant(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.numero.playerIds.includes(sessionId);
  }

  isRetired(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.numero.retiredIds.includes(sessionId);
  }

  /** Connected participants that have not guessed yet (turn candidates). */
  isTurnEligible(ctx: GameRoomContext, sessionId: string): boolean {
    return (
      this.isParticipant(ctx, sessionId) &&
      !this.isRetired(ctx, sessionId) &&
      ctx.isPlayerConnected(sessionId)
    );
  }

  /** Voters for 'Siguiente': every connected participant except the player in turn. */
  getNextVoterIds(ctx: GameRoomContext): string[] {
    const current = ctx.state.numero.currentTurnSessionId;
    return this.getPlayerIds(ctx).filter(
      (id) => id !== current && ctx.isPlayerConnected(id),
    );
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    const numero = ctx.state.numero;
    const base = { gameId: "el-numero", subPhase: numero.subPhase };
    if (!this.isParticipant(ctx, sessionId)) {
      // Spectator (joined mid-match): sees the board but has no number and no role.
      if (numero.subPhase === "playing") {
        return { ...base, spectator: true, ...this.playingView(ctx, sessionId) };
      }
      return { ...base, spectator: numero.subPhase === "assignment" };
    }
    if (numero.subPhase === "assignment") {
      return { ...base, spectator: false, ...this.assignmentView(ctx, sessionId) };
    }
    if (numero.subPhase === "playing") {
      return { ...base, spectator: false, ...this.playingView(ctx, sessionId) };
    }
    return { ...base };
  }

  private assignmentView(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    const targetId = this.assignments.get(sessionId) ?? "";
    const assigned = targetId ? this.numbers.get(targetId) : undefined;
    const submitted = assigned?.assignerId === sessionId;
    return {
      targetSessionId: targetId,
      targetName: targetId ? this.getName(ctx, targetId) : "",
      submitted,
      submittedNumber: submitted ? assigned.value : null,
      myQuestions: this.questions
        .filter((q) => q.authorSessionId === sessionId)
        .map((q) => q.text),
    };
  }

  private playingView(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    const isMyTurn = ctx.state.numero.currentTurnSessionId === sessionId;
    const numbers: Array<{ sessionId: string; name: string; number: number }> = [];
    for (const [ownerId, assigned] of this.numbers.entries()) {
      // CRITICAL: the owner never receives their own number.
      if (ownerId !== sessionId && this.isParticipant(ctx, ownerId)) {
        numbers.push({
          sessionId: ownerId,
          name: this.getName(ctx, ownerId),
          number: assigned.value,
        });
      }
    }
    return {
      numbers,
      retired: this.isParticipant(ctx, sessionId) && this.isRetired(ctx, sessionId),
      isMyTurn,
      suggestions: isMyTurn ? [...this.suggestions] : [],
    };
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    if (ctx.isPlayerConnected(sessionId)) {
      ctx.sendPrivateState(sessionId, this.getPrivateState(ctx, sessionId));
    }
  }

  syncPrivateStateToAllConnected(ctx: GameRoomContext): void {
    for (const player of ctx.getConnectedPlayers()) {
      this.syncPrivateStateForPlayer(ctx, player.sessionId);
    }
  }
}
