import { majorityThreshold } from "../../shared/QuorumTracker.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import { selectSecretForImpostor } from "../secretSelection.js";

export function syncTurnSchema(ctx: GameRoomContext, runtime: ImpostorRuntime): void {
  ctx.state.impostor.currentTurnSessionId = runtime.turnRotation.getCurrent();
  ctx.state.impostor.turnNumber = runtime.turnRotation.getTurnNumber();
}

export function beginTurns(ctx: GameRoomContext, runtime: ImpostorRuntime): void {
  const impostor = ctx.state.impostor;
  const connectedRoundIds = runtime.getConnectedActivePlayerIds(ctx);
  const allRoundIds = Array.from(impostor.roundPlayerIds);

  const impostorIndex = Math.floor(ctx.random() * connectedRoundIds.length);
  runtime.impostorSessionId = connectedRoundIds[impostorIndex];

  runtime.secret = selectSecretForImpostor({
    submissions: runtime.submissions,
    impostorSessionId: runtime.impostorSessionId,
    presetCategoryId: impostor.config.presetCategoryId,
    presetMode: impostor.config.presetMode,
    random: ctx.random,
  });

  runtime.turnRotation.start(allRoundIds, (id) => runtime.isActiveAndConnected(ctx, id), {
    shuffle: true,
    random: ctx.random,
  });

  impostor.roundPlayerIds.clear();
  for (const id of runtime.turnRotation.getOrder()) {
    impostor.roundPlayerIds.push(id);
  }

  runtime.voteQuorum.clear();
  impostor.voteRequestIds.clear();
  impostor.lastVoteOutcome.reset();
  impostor.subPhase = "turns";
  syncTurnSchema(ctx, runtime);
  impostor.voteRequestsNeeded = majorityThreshold(connectedRoundIds.length);

  ctx.setPhase("round");
  runtime.syncPrivateStateToAllConnected(ctx);
}

export function advanceTurnPointer(ctx: GameRoomContext, runtime: ImpostorRuntime): void {
  runtime.turnRotation.advance((id) => runtime.isActiveAndConnected(ctx, id));
  syncTurnSchema(ctx, runtime);
}

export function handleNextTurn(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
): void {
  const impostor = ctx.state.impostor;
  if (ctx.state.phase !== "round" || impostor.subPhase !== "turns") {
    ctx.sendError(sessionId, "INVALID_PHASE", "No estamos en la fase de turnos.");
    return;
  }

  if (impostor.currentTurnSessionId !== sessionId) {
    ctx.sendError(
      sessionId,
      "NOT_YOUR_TURN",
      "Solo el jugador en turno puede pasar al siguiente jugador.",
    );
    return;
  }

  advanceTurnPointer(ctx, runtime);
}

export function refreshVoteRequestMetrics(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
): { connectedActive: string[]; reached: boolean } {
  const impostor = ctx.state.impostor;
  const connectedActive = runtime.getConnectedActivePlayerIds(ctx);
  const status = runtime.voteQuorum.evaluate(connectedActive);

  impostor.voteRequestsNeeded = status.needed;
  impostor.voteRequestIds.clear();
  for (const id of status.activeSupporters) {
    impostor.voteRequestIds.push(id);
  }

  return { connectedActive, reached: status.reached };
}

export function shouldStartVotingFromQuorum(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
): boolean {
  if (ctx.state.impostor.subPhase !== "turns") {
    return false;
  }
  const { connectedActive, reached } = refreshVoteRequestMetrics(ctx, runtime);
  return connectedActive.length >= 2 && reached;
}

export function handleRequestVote(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
  onStartVoting: () => void,
): void {
  const impostor = ctx.state.impostor;
  if (ctx.state.phase !== "round" || impostor.subPhase !== "turns") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "Solo puedes pedir votación durante la fase de turnos.",
    );
    return;
  }

  if (!runtime.isActiveAndConnected(ctx, sessionId)) {
    ctx.sendError(
      sessionId,
      "NOT_ACTIVE_PLAYER",
      "Solo los jugadores activos pueden pedir votación.",
    );
    return;
  }

  if (typeof payload.wantVote === "boolean") {
    runtime.voteQuorum.set(sessionId, payload.wantVote);
  } else {
    runtime.voteQuorum.toggle(sessionId);
  }

  if (shouldStartVotingFromQuorum(ctx, runtime)) {
    onStartVoting();
  }
}

export function resumeTurnsAfterVote(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
): void {
  const impostor = ctx.state.impostor;
  runtime.voteSession.reset();
  runtime.voteQuorum.clear();
  impostor.voteRound = 0;
  impostor.voteCandidateIds.clear();
  impostor.votedPlayerIds.clear();
  impostor.voteRequestIds.clear();
  impostor.subPhase = "turns";

  runtime.turnRotation.ensureCurrentEligible((id) => runtime.isActiveAndConnected(ctx, id));
  syncTurnSchema(ctx, runtime);

  const connectedActive = runtime.getConnectedActivePlayerIds(ctx);
  impostor.voteRequestsNeeded = majorityThreshold(connectedActive.length);
  ctx.setPhase("round");
}
