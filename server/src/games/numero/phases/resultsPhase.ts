import { rankMatchStandings } from "../../shared/scoring.js";
import type { GameRoomContext } from "../../types.js";
import { fillMissingNumbers } from "../numbers.js";
import { NumeroResultEntry } from "../NumeroState.js";
import { type NumeroRuntime, SERVER_ASSIGNER_NAME } from "../NumeroRuntime.js";


export type NumeroEndReason = "all_guessed" | "max_rounds" | "not_enough_players" | "last_chance";

/** Closes the match and reveals every number (the only place numbers enter shared state). */
export function finishGame(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  reason: NumeroEndReason,
): void {
  const numero = ctx.state.numero;
  runtime.clearTimer();
  fillMissingNumbers(ctx, runtime);

  const rows = runtime.getPlayerIds(ctx).map((id) => ({
    sessionId: id,
    name: runtime.getName(ctx, id),
    matchPoints: runtime.matchPoints.get(id) ?? 0,
    totalPoints: ctx.getPlayer(id)?.score ?? 0,
  }));
  numero.results.clear();
  for (const row of rankMatchStandings(rows)) {
    const assigned = runtime.numbers.get(row.sessionId);
    const entry = new NumeroResultEntry();
    entry.sessionId = row.sessionId;
    entry.name = row.name;
    entry.number = assigned?.value ?? 0;
    entry.assignerSessionId = assigned?.assignerId ?? "";
    entry.assignerName = assigned?.assignerId
      ? runtime.getName(ctx, assigned.assignerId)
      : SERVER_ASSIGNER_NAME;
    entry.attempts = numero.attempts.get(row.sessionId) ?? 0;
    entry.guessed = runtime.isRetired(ctx, row.sessionId);
    entry.score = row.totalPoints;
    entry.matchPoints = row.matchPoints;
    const breakdown = runtime.breakdown.get(row.sessionId);
    entry.basePoints = breakdown?.base ?? 0;
    entry.bonusPoints = breakdown?.bonus ?? 0;
    entry.penaltyPoints = breakdown?.penalty ?? 0;
    entry.roundGuessed = breakdown?.roundGuessed ?? 0;
    entry.rank = row.rank;
    numero.results.push(entry);
  }

  numero.endReason = reason;
  numero.currentTurnSessionId = "";
  numero.turnDeadline = 0;
  numero.lastChanceTurn = false;
  numero.asked = false;
  numero.nextConfirmedIds.clear();
  runtime.suggestions = [];
  numero.subPhase = "results";
  ctx.setPhase("results");
  runtime.syncPrivateStateToAllConnected(ctx);
}
