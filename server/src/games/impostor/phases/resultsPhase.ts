import {
  applyScoreAwards,
  createZeroAwards,
  grantPoints,
  rankMatchStandings,
} from "../../shared/scoring.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import { ImpostorResultEntry, type ImpostorWinner } from "../ImpostorState.js";

export interface FinishRoundOptions {
  winner: ImpostorWinner;
  reason: string;
  impostorGuess?: string;
  impostorGuessCorrect?: boolean;
}

function computeRoundAwards(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  winner: ImpostorWinner,
): Map<string, number> {
  const impostor = ctx.state.impostor;
  const awards = createZeroAwards(impostor.roundPlayerIds);

  if (winner === "crew") {
    const remainingCrew = runtime
      .getActivePlayerIds(ctx)
      .filter((id) => id !== runtime.impostorSessionId && ctx.getPlayer(id) !== undefined);
    grantPoints(awards, remainingCrew, impostor.config.pointsNonImpostorWin);
  } else if (winner === "impostor") {
    if (ctx.getPlayer(runtime.impostorSessionId)) {
      grantPoints(awards, [runtime.impostorSessionId], impostor.config.pointsImpostorWin);
    }
  } else if (winner === "impostor_steal") {
    if (ctx.getPlayer(runtime.impostorSessionId)) {
      grantPoints(
        awards,
        [runtime.impostorSessionId],
        impostor.config.pointsImpostorSteal,
      );
    }
  }

  return awards;
}

export function finishRound(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  options: FinishRoundOptions,
): void {
  const impostor = ctx.state.impostor;
  const awards = computeRoundAwards(ctx, runtime, options.winner);
  applyScoreAwards(ctx, awards);

  impostor.result.reset();
  impostor.result.winner = options.winner;
  impostor.result.reason = options.reason;
  impostor.result.impostorSessionId = runtime.impostorSessionId;
  impostor.result.impostorName = runtime.impostorSessionId
    ? runtime.getPlayerName(ctx, runtime.impostorSessionId)
    : "";
  impostor.result.secret = runtime.secret;
  impostor.result.impostorGuess = options.impostorGuess ?? "";
  impostor.result.impostorGuessCorrect = options.impostorGuessCorrect ?? false;
  for (const [id, pts] of awards.entries()) {
    impostor.result.awardedPoints.set(id, pts);
  }
  const rows = Array.from(impostor.roundPlayerIds).map((id) => ({
    sessionId: id,
    name: runtime.getPlayerName(ctx, id),
    matchPoints: awards.get(id) ?? 0,
    totalPoints: ctx.getPlayer(id)?.score ?? 0,
  }));
  for (const row of rankMatchStandings(rows)) {
    const entry = new ImpostorResultEntry();
    entry.sessionId = row.sessionId;
    entry.name = row.name;
    entry.matchPoints = row.matchPoints;
    entry.totalPoints = row.totalPoints;
    entry.rank = row.rank;
    impostor.result.entries.push(entry);
  }

  impostor.currentTurnSessionId = "";
  impostor.voteRequestIds.clear();
  impostor.voteRequestsNeeded = 0;
  impostor.voteRound = 0;
  impostor.voteCandidateIds.clear();
  impostor.votedPlayerIds.clear();

  runtime.turnRotation.reset();
  runtime.voteQuorum.clear();
  runtime.voteSession.reset();

  impostor.subPhase = "results";
  ctx.setPhase("results");
  runtime.syncPrivateStateToAllConnected(ctx);
}
