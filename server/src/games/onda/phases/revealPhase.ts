import {
  applyScoreAwards,
  createZeroAwards,
  grantPoints,
} from "../../shared/scoring.js";
import { DEFAULT_RESULT_WINDOW_MS } from "../../shared/TurnTimer.js";
import type { GameRoomContext } from "../../types.js";
import { computeClueGiverPoints, scoreOndaDistance } from "../ondaScoring.js";
import type { OndaRuntime } from "../OndaRuntime.js";
import { OndaRevealGuess } from "../OndaState.js";

export const REVEAL_WINDOW_MS = DEFAULT_RESULT_WINDOW_MS;

interface EvaluatedGuess {
  sessionId: string;
  name: string;
  guess: number;
  locked: boolean;
  distance: number;
  points: number;
}

function evaluateGuesser(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  guesserId: string,
  target: number,
): EvaluatedGuess {
  const lockedValue = runtime.lockedGuesses.get(guesserId);
  const name = runtime.getName(ctx, guesserId);
  if (lockedValue === undefined) {
    return { sessionId: guesserId, name, guess: -1, locked: false, distance: -1, points: 0 };
  }
  const distance = Math.abs(lockedValue - target);
  const points = scoreOndaDistance(distance);
  return { sessionId: guesserId, name, guess: lockedValue, locked: true, distance, points };
}

function updateBestGuess(
  runtime: OndaRuntime,
  evaluated: readonly EvaluatedGuess[],
  spectrumLeft: string,
  spectrumRight: string,
  target: number,
): void {
  for (const item of evaluated) {
    if (!item.locked) {
      continue;
    }
    if (runtime.bestGuess === null || item.distance < runtime.bestGuess.distance) {
      runtime.bestGuess = {
        playerSessionId: item.sessionId,
        playerName: item.name,
        spectrumLeft,
        spectrumRight,
        target,
        guess: item.guess,
        distance: item.distance,
        points: item.points,
      };
    }
  }
}

/**
 * Transitions the active turn to "reveal", awards tiered points via shared scoring,
 * populates `lastReveal`, and starts the 8 s reveal window before calling `onWindowEnd`.
 */
export function revealTurn(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  onWindowEnd: () => void,
): void {
  const onda = ctx.state.onda;
  runtime.turnTimer.clear(onda);

  const clueGiverId = onda.clueGiverSessionId;
  const target = runtime.target ?? 0;
  const scoredGuesserIds = runtime
    .getPlayerIds(ctx)
    .filter((id) => id !== clueGiverId && (ctx.isPlayerConnected(id) || runtime.lockedGuesses.has(id)));

  const evaluated = scoredGuesserIds.map((id) => evaluateGuesser(ctx, runtime, id, target));
  const clueGiverPoints = computeClueGiverPoints(evaluated.map((item) => item.points));

  const awards = createZeroAwards(runtime.getPlayerIds(ctx));
  if (clueGiverId !== "") {
    grantPoints(awards, [clueGiverId], clueGiverPoints);
  }
  for (const item of evaluated) {
    grantPoints(awards, [item.sessionId], item.points);
  }
  applyScoreAwards(ctx, awards);
  for (const [id, pts] of awards.entries()) {
    if (pts !== 0) {
      runtime.matchPoints.set(id, (runtime.matchPoints.get(id) ?? 0) + pts);
    }
  }

  updateBestGuess(runtime, evaluated, onda.spectrumLeft, onda.spectrumRight, target);

  onda.lastReveal.reset();
  onda.lastReveal.spectrumLeft = onda.spectrumLeft;
  onda.lastReveal.spectrumRight = onda.spectrumRight;
  onda.lastReveal.target = target;
  onda.lastReveal.clueGiverSessionId = clueGiverId;
  onda.lastReveal.clueGiverName = runtime.getName(ctx, clueGiverId);
  onda.lastReveal.clueGiverPoints = clueGiverPoints;

  for (const item of evaluated) {
    const entry = new OndaRevealGuess();
    entry.sessionId = item.sessionId;
    entry.name = item.name;
    entry.guess = item.guess;
    entry.locked = item.locked;
    entry.distance = item.distance;
    entry.points = item.points;
    onda.lastReveal.guesses.push(entry);
  }

  if (clueGiverId !== "") {
    runtime.playedInRound.add(clueGiverId);
  }
  onda.subPhase = "reveal";
  runtime.turnTimer.startWindow(onda, {
    windowMs: REVEAL_WINDOW_MS,
    onEnd: () => {
      if (onda.subPhase === "reveal") {
        onWindowEnd();
      }
    },
  });
  runtime.syncPrivateStateToAllConnected(ctx);
}
