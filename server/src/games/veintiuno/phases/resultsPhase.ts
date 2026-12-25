import { rankMatchStandings } from "../../shared/scoring.js";
import type { GameRoomContext } from "../../types.js";
import type { VeintiunoRuntime } from "../VeintiunoRuntime.js";
import { VeintiunoResultEntry } from "../VeintiunoState.js";

export type VeintiunoEndReason = "rounds_completed" | "not_enough_players";

/** Ends the match, clears all timers and hands, and publishes the standings. */
export function finishMatch(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  reason: VeintiunoEndReason,
): void {
  const state = ctx.state.veintiuno;
  runtime.turnTimer.clear(state);
  state.resetResolution();
  state.resolutionIndex = 0;
  state.resolutionTotal = 0;
  state.hands.clear();
  runtime.hands.clear();
  runtime.votes.clear();
  runtime.deck = [];

  state.result.reset();
  state.result.reason = reason;

  const rows = Array.from(state.playerIds).map((id) => ({
    sessionId: id,
    name: runtime.getName(ctx, id),
    totalPoints: ctx.getPlayer(id)?.score ?? 0,
    matchPoints: runtime.matchPoints.get(id) ?? 0,
  }));

  for (const row of rankMatchStandings(rows)) {
    const entry = new VeintiunoResultEntry();
    entry.sessionId = row.sessionId;
    entry.name = row.name;
    entry.totalPoints = row.totalPoints;
    entry.matchPoints = row.matchPoints;
    entry.rank = row.rank;
    state.result.entries.push(entry);
  }

  state.subPhase = "results";
  ctx.setPhase("results");
  runtime.syncPrivateStateToAllConnected(ctx);
}
