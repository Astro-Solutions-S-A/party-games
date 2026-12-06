import { TurnRotation } from "../shared/TurnRotation.js";
import { TurnTimer } from "../shared/TurnTimer.js";
import type { GameRoomContext } from "../types.js";

export interface BestGuessRecord {
  playerSessionId: string;
  playerName: string;
  spectrumLeft: string;
  spectrumRight: string;
  target: number;
  guess: number;
  distance: number;
  points: number;
}

export type OndaPrivateRole = "clue_giver" | "guesser" | "spectator" | "none";

export interface OndaPrivateState {
  gameId: "la-onda";
  subPhase: string;
  spectator: boolean;
  role: OndaPrivateRole;
  /** Integer 0..100 ONLY for the active clue-giver; always null for guessers & spectators. */
  target: number | null;
  /** This guesser's own locked value (0..100), or null. Never contains others' guesses. */
  myLockedGuess: number | null;
}

/**
 * Server-only state for 'La Onda'.
 * CRITICAL: `target` and `lockedGuesses` are NEVER synchronized in OndaState before reveal.
 */
export class OndaRuntime {
  target: number | null = null;
  readonly lockedGuesses = new Map<string, number>();
  readonly usedSpectrumIds = new Set<string>();
  readonly playedInRound = new Set<string>();
  readonly matchPoints = new Map<string, number>();
  readonly names = new Map<string, string>();
  bestGuess: BestGuessRecord | null = null;
  readonly turnRotation = new TurnRotation();
  readonly turnTimer = new TurnTimer();

  clearTimer(): void {
    this.turnTimer.clear();
  }

  clear(): void {
    this.clearTimer();
    this.target = null;
    this.lockedGuesses.clear();
    this.usedSpectrumIds.clear();
    this.playedInRound.clear();
    this.matchPoints.clear();
    this.names.clear();
    this.bestGuess = null;
    this.turnRotation.reset();
  }

  getName(ctx: GameRoomContext, sessionId: string): string {
    return ctx.getPlayer(sessionId)?.name ?? this.names.get(sessionId) ?? "Jugador";
  }

  getPlayerIds(ctx: GameRoomContext): string[] {
    return Array.from(ctx.state.onda.playerIds);
  }

  isParticipant(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.onda.playerIds.includes(sessionId);
  }

  isActiveMatchSubPhase(subPhase: string): boolean {
    return subPhase === "clue" || subPhase === "guessing" || subPhase === "reveal";
  }

  isClueGiverEligible(ctx: GameRoomContext, sessionId: string): boolean {
    return this.isParticipant(ctx, sessionId) && ctx.isPlayerConnected(sessionId);
  }

  getConnectedGuesserIds(ctx: GameRoomContext): string[] {
    const clueGiverId = ctx.state.onda.clueGiverSessionId;
    return this.getPlayerIds(ctx).filter(
      (id) => id !== clueGiverId && ctx.isPlayerConnected(id),
    );
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): OndaPrivateState {
    const onda = ctx.state.onda;
    const subPhase = onda.subPhase;
    if (!this.isActiveMatchSubPhase(subPhase)) {
      return {
        gameId: "la-onda",
        subPhase,
        spectator: false,
        role: "none",
        target: null,
        myLockedGuess: null,
      };
    }

    if (!this.isParticipant(ctx, sessionId)) {
      return {
        gameId: "la-onda",
        subPhase,
        spectator: true,
        role: "spectator",
        target: null,
        myLockedGuess: null,
      };
    }

    const isClueGiver = onda.clueGiverSessionId === sessionId;
    if (isClueGiver) {
      return {
        gameId: "la-onda",
        subPhase,
        spectator: false,
        role: "clue_giver",
        target: this.target,
        myLockedGuess: null,
      };
    }

    return {
      gameId: "la-onda",
      subPhase,
      spectator: false,
      role: "guesser",
      target: null,
      myLockedGuess: this.lockedGuesses.get(sessionId) ?? null,
    };
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    if (ctx.isPlayerConnected(sessionId)) {
      ctx.sendPrivateState(
        sessionId,
        this.getPrivateState(ctx, sessionId) as unknown as Record<string, unknown>,
      );
    }
  }

  syncPrivateStateToAllConnected(ctx: GameRoomContext): void {
    for (const player of ctx.getConnectedPlayers()) {
      this.syncPrivateStateForPlayer(ctx, player.sessionId);
    }
  }
}
