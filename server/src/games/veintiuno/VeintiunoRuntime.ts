import { TurnTimer } from "../shared/TurnTimer.js";
import type { GameRoomContext } from "../types.js";
import type { Card } from "./deck.js";
import { bestTotal, isOverLimit } from "./scoring.js";
import type { VeintiunoHand } from "./VeintiunoState.js";

export type Vote = "over" | "not_over";

/** Server-side hand: the only place where the hidden card exists before the reveal. */
export interface SecretHand {
  readonly hidden: Card;
  readonly visible: Card[];
}

export interface VeintiunoPrivateState {
  gameId: "veintiuno";
  subPhase: string;
  spectator: boolean;
  hiddenCard: Card | null;
  total: number | null;
  isOver: boolean;
  myVote: Vote | null;
}

/**
 * Server-only state for '21 Mentiroso'.
 * CRITICAL: the deck, hidden cards, real totals and individual votes are never synchronized
 * before the owner's reveal.
 */
export class VeintiunoRuntime {
  deck: Card[] = [];
  readonly hands = new Map<string, SecretHand>();
  readonly votes = new Map<string, Vote>();
  readonly matchPoints = new Map<string, number>();
  readonly names = new Map<string, string>();
  /** Match seating; fixes the order of hands and of the resolution. */
  seating: string[] = [];
  /** Who opened the resolution of the latest round. */
  lastStarterId = "";
  resolutionQueue: string[] = [];
  readonly turnTimer = new TurnTimer();

  clearTimer(): void {
    this.turnTimer.clear();
  }

  clear(): void {
    this.clearTimer();
    this.deck = [];
    this.hands.clear();
    this.votes.clear();
    this.matchPoints.clear();
    this.names.clear();
    this.seating = [];
    this.lastStarterId = "";
    this.resolutionQueue = [];
  }

  getName(ctx: GameRoomContext, sessionId: string): string {
    return ctx.getPlayer(sessionId)?.name ?? this.names.get(sessionId) ?? "Jugador";
  }

  isParticipant(ctx: GameRoomContext, sessionId: string): boolean {
    return ctx.state.veintiuno.playerIds.includes(sessionId);
  }

  isActiveMatchSubPhase(subPhase: string): boolean {
    return subPhase === "drawing" || subPhase === "voting" || subPhase === "reveal";
  }

  getSyncedHand(ctx: GameRoomContext, sessionId: string): VeintiunoHand | undefined {
    return Array.from(ctx.state.veintiuno.hands).find((hand) => hand.sessionId === sessionId);
  }

  getPrivateState(ctx: GameRoomContext, sessionId: string): VeintiunoPrivateState {
    const subPhase = ctx.state.veintiuno.subPhase;
    const active = this.isActiveMatchSubPhase(subPhase);
    const spectator = active && !this.isParticipant(ctx, sessionId);
    const hand = active && !spectator ? this.hands.get(sessionId) : undefined;
    const cards = hand ? [hand.hidden, ...hand.visible] : null;
    return {
      gameId: "veintiuno",
      subPhase,
      spectator,
      hiddenCard: hand ? { ...hand.hidden } : null,
      total: cards ? bestTotal(cards) : null,
      isOver: cards ? isOverLimit(cards) : false,
      myVote: hand ? (this.votes.get(sessionId) ?? null) : null,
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
