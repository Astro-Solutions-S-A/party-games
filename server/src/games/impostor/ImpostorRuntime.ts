import { QuorumTracker } from "../shared/QuorumTracker.js";
import { TurnRotation } from "../shared/TurnRotation.js";
import { VoteSession } from "../shared/VoteSession.js";
import type { GameRoomContext } from "../types.js";
import type { PoolEntry } from "./secretSelection.js";

export interface ImpostorPrivateState {
  gameId: "impostor";
  roundNumber: number;
  role: "impostor" | "crew" | null;
  secret?: string;
  myEntries?: string[];
}

const ACTIVE_SECRET_SUBPHASES = new Set([
  "turns",
  "voting",
  "revote",
  "impostor_guess",
]);

/**
 * Private server-only state for an Impostor round — NEVER synced to clients during active play.
 */
export class ImpostorRuntime {
  submissions: PoolEntry[] = [];
  impostorSessionId: string = "";
  secret: string = "";
  readonly turnRotation = new TurnRotation();
  readonly voteQuorum = new QuorumTracker();
  readonly voteSession = new VoteSession({ allowSelfVote: false, maxRounds: 2 });
  readonly playerNamesSnapshot = new Map<string, string>();

  clear(): void {
    this.submissions = [];
    this.impostorSessionId = "";
    this.secret = "";
    this.turnRotation.reset();
    this.voteQuorum.clear();
    this.voteSession.reset();
    this.playerNamesSnapshot.clear();
  }

  isRoundParticipant(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.impostor.roundPlayerIds.includes(sessionId);
  }

  isActivePlayer(ctx: GameRoomContext, sessionId: string): boolean {
    return (
      ctx.state.impostor.roundPlayerIds.includes(sessionId) &&
      !ctx.state.impostor.ejectedPlayerIds.includes(sessionId)
    );
  }

  isActiveAndConnected(ctx: GameRoomContext, sessionId: string): boolean {
    return this.isActivePlayer(ctx, sessionId) && ctx.isPlayerConnected(sessionId);
  }

  getActivePlayerIds(ctx: GameRoomContext): string[] {
    const ejected = new Set(ctx.state.impostor.ejectedPlayerIds);
    return Array.from(ctx.state.impostor.roundPlayerIds).filter((id) => !ejected.has(id));
  }

  getConnectedActivePlayerIds(ctx: GameRoomContext): string[] {
    return this.getActivePlayerIds(ctx).filter((id) => ctx.isPlayerConnected(id));
  }

  getRemainingCrewCount(ctx: GameRoomContext): number {
    return this.getActivePlayerIds(ctx).filter((id) => id !== this.impostorSessionId)
      .length;
  }

  getPlayerName(ctx: GameRoomContext, sessionId: string): string {
    return (
      ctx.getPlayer(sessionId)?.name ??
      this.playerNamesSnapshot.get(sessionId) ??
      "Jugador"
    );
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): Record<string, unknown> {
    const subPhase = ctx.state.impostor.subPhase;
    const roundNumber = ctx.state.roundNumber;

    if (subPhase === "submission") {
      const myEntries = this.submissions
        .filter((entry) => entry.authorSessionId === sessionId)
        .map((entry) => entry.text);
      return this.toRecord({
        gameId: "impostor",
        roundNumber,
        role: null,
        myEntries,
      });
    }

    if (ACTIVE_SECRET_SUBPHASES.has(subPhase) && this.isRoundParticipant(ctx, sessionId)) {
      if (sessionId === this.impostorSessionId) {
        // CRITICAL: Never include `secret` property for the impostor.
        return this.toRecord({
          gameId: "impostor",
          roundNumber,
          role: "impostor",
        });
      }

      return this.toRecord({
        gameId: "impostor",
        roundNumber,
        role: "crew",
        secret: this.secret,
      });
    }

    return this.toRecord({
      gameId: "impostor",
      roundNumber,
      role: null,
    });
  }

  syncPrivateStateForPlayer(ctx: GameRoomContext, sessionId: string): void {
    if (!ctx.isPlayerConnected(sessionId)) {
      return;
    }
    ctx.sendPrivateState(sessionId, this.getPrivateState(ctx, sessionId));
  }

  syncPrivateStateToAllConnected(ctx: GameRoomContext): void {
    for (const player of ctx.getConnectedPlayers()) {
      this.syncPrivateStateForPlayer(ctx, player.sessionId);
    }
  }

  private toRecord(view: ImpostorPrivateState): Record<string, unknown> {
    return view as unknown as Record<string, unknown>;
  }
}
