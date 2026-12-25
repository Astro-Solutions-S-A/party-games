import { shuffleArray } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import { type Card, createShuffledDeck } from "../deck.js";
import { hardSum, isOverLimit } from "../scoring.js";
import type { SecretHand, VeintiunoRuntime } from "../VeintiunoRuntime.js";
import { VeintiunoCard, VeintiunoHand } from "../VeintiunoState.js";
import { finishMatch } from "./resultsPhase.js";
import { startResolution } from "./votingPhase.js";

export function startMatch(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  minPlayers: number,
): void {
  const connected = ctx.getConnectedPlayers();
  if (connected.length < minPlayers) {
    const hostId = ctx.state.hostSessionId;
    if (hostId) {
      ctx.sendError(
        hostId,
        "MIN_PLAYERS_REQUIRED",
        `Se necesitan al menos ${minPlayers} jugadores conectados para empezar.`,
      );
    }
    return;
  }

  runtime.clear();
  const state = ctx.state.veintiuno;
  state.resetRound();
  ctx.state.roundNumber += 1;

  for (const player of connected) {
    state.playerIds.push(player.sessionId);
    runtime.names.set(player.sessionId, player.name);
    runtime.matchPoints.set(player.sessionId, 0);
  }
  runtime.seating = shuffleArray(Array.from(state.playerIds), ctx.random);

  state.totalRounds = state.config.rounds;
  dealRound(ctx, runtime);
}

function publicCard(card: Card): VeintiunoCard {
  const schema = new VeintiunoCard();
  schema.rank = card.rank;
  schema.suit = card.suit;
  return schema;
}

function dealHand(ctx: GameRoomContext, runtime: VeintiunoRuntime, sessionId: string): void {
  // Two cards per seat always fit in a fresh deck.
  const hand: SecretHand = { hidden: runtime.deck.pop()!, visible: [runtime.deck.pop()!] };
  runtime.hands.set(sessionId, hand);

  const synced = new VeintiunoHand();
  synced.sessionId = sessionId;
  synced.name = runtime.getName(ctx, sessionId);
  synced.cards.push(publicCard(hand.visible[0]));
  synced.visibleSum = hardSum(hand.visible);
  ctx.state.veintiuno.hands.push(synced);
}

/** Deals a fresh round to every remaining participant and opens the drawing clock. */
function dealRound(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  const state = ctx.state.veintiuno;
  state.currentRound += 1;
  state.turnNumber += 1;
  state.resetResolution();
  state.resolutionIndex = 0;
  state.resolutionTotal = 0;
  state.hands.clear();
  runtime.hands.clear();
  runtime.votes.clear();

  const dealt = runtime.seating.filter((id) => runtime.isParticipant(ctx, id));
  runtime.deck = createShuffledDeck(dealt.length, ctx.random);
  for (const id of dealt) {
    dealHand(ctx, runtime, id);
  }

  state.subPhase = "drawing";
  ctx.setPhase("round");
  runtime.turnTimer.startTurn(state, {
    durationSeconds: state.config.drawSeconds,
    onTimeout: () => endDrawing(ctx, runtime),
  });
  runtime.syncPrivateStateToAllConnected(ctx);
}

export function advanceRound(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  const state = ctx.state.veintiuno;
  if (state.currentRound >= state.totalRounds) {
    finishMatch(ctx, runtime, "rounds_completed");
    return;
  }
  dealRound(ctx, runtime);
}

/** Everyone who has not stood stands, then hands are resolved one at a time. */
function endDrawing(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  const state = ctx.state.veintiuno;
  if (state.subPhase !== "drawing") {
    return;
  }
  for (const hand of state.hands) {
    hand.stood = true;
  }
  startResolution(ctx, runtime, () => advanceRound(ctx, runtime));
}

/** Ends drawing early once every connected participant stood; with none connected, the clock decides. */
export function maybeEndDrawing(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  if (ctx.state.veintiuno.subPhase !== "drawing") {
    return;
  }
  const connected = Array.from(ctx.state.veintiuno.hands).filter((hand) =>
    ctx.isPlayerConnected(hand.sessionId),
  );
  if (connected.length > 0 && connected.every((hand) => hand.stood)) {
    endDrawing(ctx, runtime);
  }
}

/** Validates that the sender may still act on their own hand. Errors go only to them. */
function activeHand(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  sessionId: string,
): VeintiunoHand | null {
  if (ctx.state.veintiuno.subPhase !== "drawing") {
    ctx.sendError(sessionId, "INVALID_PHASE", "Ahora no se pueden pedir cartas ni plantarse.");
    return null;
  }
  const synced = runtime.getSyncedHand(ctx, sessionId);
  if (!synced || !runtime.isParticipant(ctx, sessionId)) {
    ctx.sendError(
      sessionId,
      "SPECTATOR_CANNOT_PLAY",
      "Los espectadores no pueden participar hasta la próxima partida.",
    );
    return null;
  }
  if (synced.stood) {
    ctx.sendError(sessionId, "ALREADY_STOOD", "Ya te plantaste en esta ronda.");
    return null;
  }
  return synced;
}

export function handleDrawCard(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  const hand = runtime.hands.get(sessionId);
  // The request names what the sender saw when tapping: the deal (match and round) and
  // the face-up cards in their hand. A repeated tap has an old count; one the SDK queued
  // while offline can arrive in a later round or match. Both are dropped silently, before
  // any check that would answer with an error. Missing or malformed values never match.
  const sameDeal =
    payload.roundNumber === ctx.state.roundNumber &&
    payload.currentRound === ctx.state.veintiuno.currentRound;
  if (!sameDeal || (hand && payload.cardCount !== hand.visible.length)) {
    return;
  }
  const synced = activeHand(ctx, runtime, sessionId);
  if (!synced || !hand) {
    return;
  }
  if (isOverLimit([hand.hidden, ...hand.visible])) {
    ctx.sendError(sessionId, "OVER_LIMIT", "Te pasaste de 21: ya no puedes pedir más cartas.");
    return;
  }

  // The deck cannot run out within a round (see createShuffledDeck).
  const card = runtime.deck.pop()!;
  hand.visible.push(card);
  synced.cards.push(publicCard(card));
  synced.visibleSum = hardSum(hand.visible);
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
}

export function handleStand(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  sessionId: string,
): void {
  const synced = activeHand(ctx, runtime, sessionId);
  if (!synced) {
    return;
  }
  synced.stood = true;
  maybeEndDrawing(ctx, runtime);
}
