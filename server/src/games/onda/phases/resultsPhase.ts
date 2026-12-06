import { rankMatchStandings } from "../../shared/scoring.js";
import type { GameRoomContext } from "../../types.js";
import type { OndaRuntime } from "../OndaRuntime.js";
import { OndaResultEntry } from "../OndaState.js";

export type OndaEndReason = "rounds_completed" | "not_enough_players";

/**
 * Ends the 'La Onda' match, clears all timers and active turn state,
 * and populates match standings plus the best guess of the match.
 */
export function finishMatch(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  reason: OndaEndReason,
): void {
  const onda = ctx.state.onda;
  runtime.turnTimer.clear(onda);
  onda.lastReveal.reset();
  onda.clueGiverSessionId = "";
  onda.spectrumLeft = "";
  onda.spectrumRight = "";
  onda.redrawUsed = false;
  onda.lockedGuesserIds.clear();
  onda.eligibleGuesserCount = 0;
  runtime.target = null;
  runtime.lockedGuesses.clear();

  onda.result.reset();
  onda.result.reason = reason;

  const rows = runtime.getPlayerIds(ctx).map((id) => ({
    sessionId: id,
    name: runtime.getName(ctx, id),
    totalPoints: ctx.getPlayer(id)?.score ?? 0,
    matchPoints: runtime.matchPoints.get(id) ?? 0,
  }));

  for (const row of rankMatchStandings(rows)) {
    const entry = new OndaResultEntry();
    entry.sessionId = row.sessionId;
    entry.name = row.name;
    entry.totalPoints = row.totalPoints;
    entry.matchPoints = row.matchPoints;
    entry.rank = row.rank;
    onda.result.entries.push(entry);
  }

  if (runtime.bestGuess !== null) {
    const best = runtime.bestGuess;
    onda.result.bestGuess.hasBest = true;
    onda.result.bestGuess.playerSessionId = best.playerSessionId;
    onda.result.bestGuess.playerName = best.playerName;
    onda.result.bestGuess.spectrumLeft = best.spectrumLeft;
    onda.result.bestGuess.spectrumRight = best.spectrumRight;
    onda.result.bestGuess.target = best.target;
    onda.result.bestGuess.guess = best.guess;
    onda.result.bestGuess.distance = best.distance;
    onda.result.bestGuess.points = best.points;
  }

  onda.subPhase = "results";
  ctx.setPhase("results");
  runtime.syncPrivateStateToAllConnected(ctx);
}
