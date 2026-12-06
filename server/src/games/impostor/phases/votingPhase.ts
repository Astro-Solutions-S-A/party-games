import type { CastVoteError, VoteTallyResult } from "../../shared/VoteSession.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import { VoteTallyEntry } from "../ImpostorState.js";
import { finishRound } from "./resultsPhase.js";
import { resumeTurnsAfterVote } from "./turnsPhase.js";

const CAST_VOTE_ERRORS: Record<CastVoteError, { code: string; message: string }> = {
  INACTIVE: { code: "INVALID_PHASE", message: "No hay una votación activa." },
  ALREADY_VOTED: { code: "ALREADY_VOTED", message: "Ya emitiste tu voto." },
  INVALID_TARGET: {
    code: "INVALID_VOTE_TARGET",
    message: "El jugador seleccionado no es un candidato válido en esta votación.",
  },
  SELF_VOTE_FORBIDDEN: {
    code: "SELF_VOTE_FORBIDDEN",
    message: "No puedes votarte a ti mismo.",
  },
};

export function syncVoteSchemaState(ctx: GameRoomContext, runtime: ImpostorRuntime): void {
  const impostor = ctx.state.impostor;
  impostor.voteRound = runtime.voteSession.currentRound;
  impostor.voteCandidateIds.clear();
  for (const id of runtime.voteSession.getCandidateIds()) {
    impostor.voteCandidateIds.push(id);
  }
  impostor.votedPlayerIds.clear();
  for (const id of runtime.voteSession.getVotedIds()) {
    impostor.votedPlayerIds.push(id);
  }
}

export function startVoting(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  voteRound: number,
  candidateIds: readonly string[],
): void {
  const impostor = ctx.state.impostor;
  runtime.voteSession.start(candidateIds, voteRound);
  runtime.voteQuorum.clear();

  impostor.voteRequestIds.clear();
  impostor.voteRequestsNeeded = 0;
  impostor.subPhase = voteRound === 1 ? "voting" : "revote";
  syncVoteSchemaState(ctx, runtime);

  ctx.setPhase("vote");
}

function writeVoteOutcomeTallies(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  tally: VoteTallyResult,
): void {
  const outcome = ctx.state.impostor.lastVoteOutcome;
  outcome.reset();
  for (const candidateId of tally.sortedCandidates) {
    const entry = new VoteTallyEntry();
    entry.targetSessionId = candidateId;
    entry.targetName = runtime.getPlayerName(ctx, candidateId);
    entry.votes = tally.counts.get(candidateId) ?? 0;
    outcome.tallies.push(entry);
  }
}

function handleEjectedPlayer(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  ejectedId: string,
): void {
  const impostor = ctx.state.impostor;
  const outcome = impostor.lastVoteOutcome;
  const wasImpostor = ejectedId === runtime.impostorSessionId;

  impostor.ejectedPlayerIds.push(ejectedId);
  outcome.outcomeType = "ejected";
  outcome.ejectedSessionId = ejectedId;
  outcome.ejectedName = runtime.getPlayerName(ctx, ejectedId);
  outcome.wasImpostor = wasImpostor;

  if (wasImpostor) {
    syncVoteSchemaState(ctx, runtime);
    if (ctx.getPlayer(runtime.impostorSessionId)) {
      impostor.subPhase = "impostor_guess";
      ctx.setPhase("vote");
    } else {
      finishRound(ctx, runtime, {
        winner: "crew",
        reason: "¡El impostor fue descubierto! Ganan los inocentes.",
      });
    }
    return;
  }

  const remainingCrew = runtime.getRemainingCrewCount(ctx);
  if (remainingCrew <= impostor.config.impostorWinRemainingCrew) {
    const plural =
      remainingCrew === 1 ? "queda 1 inocente" : `quedan ${remainingCrew} inocentes`;
    finishRound(ctx, runtime, {
      winner: "impostor",
      reason: `¡El impostor ganó porque solo ${plural}!`,
    });
    return;
  }

  resumeTurnsAfterVote(ctx, runtime);
}

export function handleCastVote(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  const impostor = ctx.state.impostor;
  if (
    ctx.state.phase !== "vote" ||
    (impostor.subPhase !== "voting" && impostor.subPhase !== "revote")
  ) {
    ctx.sendError(sessionId, "INVALID_PHASE", "No hay una votación activa.");
    return;
  }

  if (!runtime.isActiveAndConnected(ctx, sessionId)) {
    ctx.sendError(
      sessionId,
      "NOT_ACTIVE_PLAYER",
      "Solo los jugadores activos pueden votar.",
    );
    return;
  }

  const targetSessionId =
    typeof payload.targetSessionId === "string" ? payload.targetSessionId : "";
  const result = runtime.voteSession.castVote(sessionId, targetSessionId);
  if (!result.ok) {
    const err = CAST_VOTE_ERRORS[result.error];
    ctx.sendError(sessionId, err.code, err.message);
    return;
  }

  impostor.votedPlayerIds.push(sessionId);
  maybeResolveVote(ctx, runtime);
}

export function maybeResolveVote(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
): void {
  const impostor = ctx.state.impostor;
  if (impostor.subPhase !== "voting" && impostor.subPhase !== "revote") {
    return;
  }

  const resolution = runtime.voteSession.tryResolve(
    runtime.getConnectedActivePlayerIds(ctx),
  );
  if (resolution.status === "pending") {
    return;
  }

  writeVoteOutcomeTallies(ctx, runtime, resolution.tally);
  const outcome = impostor.lastVoteOutcome;

  if (resolution.status === "revote") {
    for (const tiedId of resolution.tiedIds) {
      outcome.tiedPlayerIds.push(tiedId);
    }
    outcome.outcomeType = "tie_revote";
    impostor.subPhase = "revote";
    syncVoteSchemaState(ctx, runtime);
    ctx.setPhase("vote");
    return;
  }

  if (resolution.status === "no_winner") {
    for (const tiedId of resolution.tiedIds) {
      outcome.tiedPlayerIds.push(tiedId);
    }
    outcome.outcomeType = "tie_no_ejection";
    resumeTurnsAfterVote(ctx, runtime);
    return;
  }

  handleEjectedPlayer(ctx, runtime, resolution.winnerId);
}
