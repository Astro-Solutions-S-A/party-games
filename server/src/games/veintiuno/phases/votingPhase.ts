import { haveAllConnectedVoted } from "../../shared/VoteSession.js";
import type { GameRoomContext } from "../../types.js";
import { handKind } from "../scoring.js";
import type { VeintiunoRuntime, Vote } from "../VeintiunoRuntime.js";
import { revealHand } from "./revealPhase.js";

/** Orders this round's hands, opening with the seat after the previous round's opener. */
export function startResolution(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  onRoundEnd: () => void,
): void {
  const seats = runtime.seating;
  const from = seats.indexOf(runtime.lastStarterId) + 1;
  runtime.resolutionQueue = [...seats.slice(from), ...seats.slice(0, from)].filter((id) =>
    runtime.hands.has(id),
  );
  runtime.lastStarterId = runtime.resolutionQueue[0] ?? "";
  ctx.state.veintiuno.resolutionTotal = runtime.resolutionQueue.length;
  resolveNextHand(ctx, runtime, onRoundEnd);
}

/** Puts the next hand in the spotlight: a vote for 12-20 visible, a direct reveal otherwise. */
function resolveNextHand(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  onRoundEnd: () => void,
): void {
  const state = ctx.state.veintiuno;
  runtime.turnTimer.clear(state);
  const judgedId = runtime.resolutionQueue[state.resolutionIndex];
  if (judgedId === undefined) {
    onRoundEnd();
    return;
  }
  state.resetResolution();
  runtime.votes.clear();
  state.resolutionIndex += 1;
  state.judgedSessionId = judgedId;
  state.turnNumber += 1;

  const next = (): void => resolveNextHand(ctx, runtime, onRoundEnd);
  if (handKind(runtime.getSyncedHand(ctx, judgedId)!.visibleSum) !== "voted") {
    revealHand(ctx, runtime, next);
    return;
  }

  state.subPhase = "voting";
  ctx.setPhase("vote");
  refreshVoteCounts(ctx, runtime);
  runtime.turnTimer.startTurn(state, {
    durationSeconds: state.config.voteSeconds,
    onTimeout: () => revealHand(ctx, runtime, next),
  });
  runtime.syncPrivateStateToAllConnected(ctx);
}

function connectedVoterIds(ctx: GameRoomContext): string[] {
  const state = ctx.state.veintiuno;
  return Array.from(state.playerIds).filter(
    (id) => id !== state.judgedSessionId && ctx.isPlayerConnected(id),
  );
}

/** A cast vote stays valid, so its voter still counts as eligible after disconnecting. */
function refreshVoteCounts(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  const state = ctx.state.veintiuno;
  state.votesCast = runtime.votes.size;
  state.eligibleVoterCount = new Set([...connectedVoterIds(ctx), ...runtime.votes.keys()]).size;
}

/**
 * Re-counts the open vote and reveals once every connected eligible voter has voted.
 * `next` moves to the following hand after the reveal window.
 */
function maybeCloseVote(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  next: () => void,
): void {
  refreshVoteCounts(ctx, runtime);
  if (haveAllConnectedVoted(connectedVoterIds(ctx), runtime.votes)) {
    revealHand(ctx, runtime, next);
  }
}

/** Re-evaluates the open vote after a voter votes, drops, leaves or returns. */
export function recheckVote(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  onRoundEnd: () => void,
): void {
  if (ctx.state.veintiuno.subPhase === "voting") {
    maybeCloseVote(ctx, runtime, () => resolveNextHand(ctx, runtime, onRoundEnd));
  }
}

function voteError(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  sessionId: string,
  vote: unknown,
): [code: string, message: string] | null {
  const state = ctx.state.veintiuno;
  if (state.subPhase !== "voting") {
    return ["INVALID_PHASE", "Ahora no hay ninguna votación abierta."];
  }
  if (!runtime.isParticipant(ctx, sessionId) || !runtime.hands.has(sessionId)) {
    return ["SPECTATOR_CANNOT_PLAY", "Los espectadores no pueden participar hasta la próxima partida."];
  }
  if (state.judgedSessionId === sessionId) {
    return ["CANNOT_VOTE_SELF", "No puedes votar sobre tu propia mano."];
  }
  if (runtime.votes.has(sessionId)) {
    return ["ALREADY_VOTED", "Ya fijaste tu voto."];
  }
  if (vote !== "over" && vote !== "not_over") {
    return ["INVALID_VOTE", "El voto debe ser 'Se pasó' o 'No se pasó'."];
  }
  return null;
}

export function handleCastVote(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
  onRoundEnd: () => void,
): void {
  const error = voteError(ctx, runtime, sessionId, payload.vote);
  if (error) {
    ctx.sendError(sessionId, ...error);
    return;
  }
  runtime.votes.set(sessionId, payload.vote as Vote);
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
  recheckVote(ctx, runtime, onRoundEnd);
}
