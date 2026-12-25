import { applyScoreAwards, grantPoints } from "../../shared/scoring.js";
import { DEFAULT_RESULT_WINDOW_MS } from "../../shared/TurnTimer.js";
import { tallyVotes } from "../../shared/VoteSession.js";
import type { GameRoomContext } from "../../types.js";
import { BLACKJACK_LIMIT, CORRECT_VOTE_POINTS } from "../constants.js";
import { bestTotal, handKind, scoreHand } from "../scoring.js";
import type { VeintiunoRuntime, Vote } from "../VeintiunoRuntime.js";
import { VeintiunoRevealVote } from "../VeintiunoState.js";

export const REVEAL_WINDOW_MS = DEFAULT_RESULT_WINDOW_MS;

/** Majority of the votes cast; a tie (including no votes) means "not over". */
function tableVerdict(votes: ReadonlyMap<string, Vote>): boolean {
  const { counts } = tallyVotes(["over", "not_over"], votes);
  return counts.get("over")! > counts.get("not_over")!;
}

/** Fills `lastReveal.votes` in seating order, so it says nothing about who voted first. */
function revealVotes(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  isOver: boolean,
): void {
  for (const id of runtime.seating) {
    const vote = runtime.votes.get(id);
    if (vote === undefined) {
      continue;
    }
    const entry = new VeintiunoRevealVote();
    entry.sessionId = id;
    entry.name = runtime.getName(ctx, id);
    entry.saidOver = vote === "over";
    entry.correct = entry.saidOver === isOver;
    entry.points = entry.correct ? CORRECT_VOTE_POINTS : 0;
    ctx.state.veintiuno.lastReveal.votes.push(entry);
  }
}

function awardRevealPoints(ctx: GameRoomContext, runtime: VeintiunoRuntime): void {
  const reveal = ctx.state.veintiuno.lastReveal;
  const awards = new Map<string, number>();
  grantPoints(awards, [reveal.sessionId], reveal.handPoints);
  for (const vote of reveal.votes) {
    grantPoints(awards, [vote.sessionId], vote.points);
  }
  applyScoreAwards(ctx, awards);
  for (const [id, points] of awards) {
    runtime.matchPoints.set(id, (runtime.matchPoints.get(id) ?? 0) + points);
  }
}

/**
 * Publishes the judged hand, awards its points and votes, and holds the reveal window
 * before calling `onWindowEnd`. This is the first moment the hidden card leaves the server.
 */
export function revealHand(
  ctx: GameRoomContext,
  runtime: VeintiunoRuntime,
  onWindowEnd: () => void,
): void {
  const state = ctx.state.veintiuno;
  runtime.turnTimer.clear(state);
  const judgedId = state.judgedSessionId;
  const hand = runtime.hands.get(judgedId)!;
  const synced = runtime.getSyncedHand(ctx, judgedId)!;
  const total = bestTotal([hand.hidden, ...hand.visible]);
  const isOver = total > BLACKJACK_LIMIT;
  const kind = handKind(synced.visibleSum);

  const reveal = state.lastReveal;
  reveal.reset();
  reveal.sessionId = judgedId;
  reveal.name = runtime.getName(ctx, judgedId);
  reveal.kind = kind;
  reveal.hiddenRank = hand.hidden.rank;
  reveal.hiddenSuit = hand.hidden.suit;
  reveal.total = total;
  reveal.isOver = isOver;
  reveal.tableSaidOver = kind === "voted" && tableVerdict(runtime.votes);
  reveal.handPoints = scoreHand(kind, total, reveal.tableSaidOver);
  revealVotes(ctx, runtime, isOver);
  awardRevealPoints(ctx, runtime);

  synced.resolved = true;
  state.subPhase = "reveal";
  ctx.setPhase("round");
  runtime.turnTimer.startWindow(state, {
    windowMs: REVEAL_WINDOW_MS,
    onEnd: onWindowEnd,
  });
  runtime.syncPrivateStateToAllConnected(ctx);
}
