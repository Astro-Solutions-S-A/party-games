import { shuffleArray } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import type { NumeroRuntime } from "../NumeroRuntime.js";
import { checkValue, describeValidValues } from "../themes.js";
import { fillMissingNumbers } from "../numbers.js";
import { finishGame } from "./resultsPhase.js";

const MAX_SUGGESTIONS = 3;
/** ADR-012: grace for the player in turn to return after a disconnect. */
export const GRACE_MS = 15_000;
/** ADR-012/013: the guess result is shown this long before the next turn clock starts. */
export const RESULT_WINDOW_MS = 8_000;

export function beginPlay(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const numero = ctx.state.numero;
  fillMissingNumbers(ctx, runtime);
  for (const id of runtime.getPlayerIds(ctx)) {
    numero.attempts.set(id, 0);
  }
  numero.subPhase = "playing";
  numero.currentRound = 1;
  runtime.playedThisRound.clear();
  runtime.turnRotation.start(
    runtime.getPlayerIds(ctx),
    (id) => runtime.isTurnEligible(ctx, id),
    { shuffle: true, random: ctx.random },
  );
  startTurn(ctx, runtime);
}

function clearTurn(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const numero = ctx.state.numero;
  runtime.clearTimer();
  runtime.nextQuorum.clear();
  runtime.suggestions = [];
  numero.currentTurnSessionId = "";
  numero.turnDeadline = 0;
  numero.turnStartsAt = 0;
  numero.graceDeadline = 0;
  numero.asked = false;
  numero.nextConfirmedIds.clear();
  numero.nextNeeded = 0;
}

/**
 * Publishes the turn held by the rotation. With `delayMs > 0` the holder is announced
 * immediately but the turn clock (deadline, timer) only starts when the delay ends.
 */
export function startTurn(ctx: GameRoomContext, runtime: NumeroRuntime, delayMs = 0): void {
  const numero = ctx.state.numero;
  clearTurn(ctx, runtime);
  const current = runtime.turnRotation.getCurrent();
  if (current !== "") {
    numero.currentTurnSessionId = current;
    numero.turnNumber = runtime.turnRotation.getTurnNumber();
    numero.turnSecondsTotal = numero.config.turnSeconds;
    numero.serverTime = Date.now();
    runtime.suggestions = shuffleArray(
      runtime.questions.map((q) => q.text),
      ctx.random,
    ).slice(0, MAX_SUGGESTIONS);
    if (delayMs > 0) {
      numero.turnStartsAt = numero.serverTime + delayMs;
      const timer = setTimeout(() => runTurnClock(ctx, runtime, current), delayMs);
      timer.unref?.();
      runtime.timer = timer;
    } else {
      armTurnClock(ctx, runtime, current);
    }
  }
  runtime.syncPrivateStateToAllConnected(ctx);
}

function armTurnClock(ctx: GameRoomContext, runtime: NumeroRuntime, holder: string): void {
  const numero = ctx.state.numero;
  numero.turnStartsAt = 0;
  numero.serverTime = Date.now();
  numero.turnDeadline = numero.serverTime + numero.config.turnSeconds * 1000;
  const timer = setTimeout(() => onTurnTimeout(ctx, runtime, holder), numero.config.turnSeconds * 1000);
  timer.unref?.();
  runtime.timer = timer;
  if (!ctx.isPlayerConnected(holder)) {
    startGrace(ctx, runtime);
  }
  evaluateNextQuorum(ctx, runtime);
}

/** The result window ended: the holder's clock starts now. */
function runTurnClock(ctx: GameRoomContext, runtime: NumeroRuntime, holder: string): void {
  runtime.timer = null;
  const numero = ctx.state.numero;
  if (numero.subPhase !== "playing" || numero.currentTurnSessionId !== holder) {
    return;
  }
  armTurnClock(ctx, runtime, holder);
  runtime.syncPrivateStateToAllConnected(ctx);
}

function onTurnTimeout(ctx: GameRoomContext, runtime: NumeroRuntime, turnOwner: string): void {
  runtime.timer = null;
  const numero = ctx.state.numero;
  if (numero.subPhase === "playing" && numero.currentTurnSessionId === turnOwner) {
    // A turn that ends while its holder is disconnected is not counted as used.
    advanceTurn(ctx, runtime, ctx.isPlayerConnected(turnOwner));
  }
}

/** The player in turn dropped: the timer keeps running; they have up to 15 s to return. */
export function startGrace(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const numero = ctx.state.numero;
  const holder = numero.currentTurnSessionId;
  if (holder === "" || runtime.graceTimer !== null || numero.turnStartsAt > 0) {
    return;
  }
  const deadline = Math.min(Date.now() + GRACE_MS, numero.turnDeadline);
  numero.graceDeadline = deadline;
  const timer = setTimeout(() => {
    runtime.graceTimer = null;
    if (numero.subPhase === "playing" && numero.currentTurnSessionId === holder && !ctx.isPlayerConnected(holder)) {
      advanceTurn(ctx, runtime, false);
    }
  }, Math.max(0, deadline - Date.now()));
  timer.unref?.();
  runtime.graceTimer = timer;
}

/** The holder came back in time: same turn, same deadline. */
export function endGrace(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  runtime.clearGrace();
  ctx.state.numero.graceDeadline = 0;
}

/**
 * Moves to the next turn. `markPlayed` is false when the holder left/dropped, so
 * their turn is not consumed. Ends the match when no further round is allowed.
 */
export function advanceTurn(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  markPlayed: boolean,
  delayMs = 0,
): void {
  const numero = ctx.state.numero;
  const current = numero.currentTurnSessionId;
  if (markPlayed && current !== "") {
    runtime.playedThisRound.add(current);
  }
  const fresh = (id: string): boolean =>
    runtime.isTurnEligible(ctx, id) && !runtime.playedThisRound.has(id);

  let next = runtime.turnRotation.advance(fresh);
  if (next === "") {
    const unretired = runtime.getPlayerIds(ctx).filter((id) => !runtime.isRetired(ctx, id));
    if (unretired.length === 0) {
      finishGame(ctx, runtime, "all_guessed");
      return;
    }
    if (unretired.some((id) => ctx.isPlayerConnected(id))) {
      numero.currentRound += 1;
      if (numero.currentRound > numero.config.maxRounds) {
        numero.currentRound = numero.config.maxRounds;
        finishGame(ctx, runtime, "max_rounds");
        return;
      }
      runtime.playedThisRound.clear();
      next = runtime.turnRotation.advance((id) => runtime.isTurnEligible(ctx, id));
    }
  }
  startTurn(ctx, runtime, delayMs);
}

/** Re-evaluates 'Siguiente' quorum among the OTHER connected participants. */
export function evaluateNextQuorum(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const numero = ctx.state.numero;
  if (numero.subPhase !== "playing" || numero.currentTurnSessionId === "") {
    return;
  }
  const status = runtime.nextQuorum.evaluate(runtime.getNextVoterIds(ctx));
  numero.nextNeeded = status.needed;
  numero.nextConfirmedIds.clear();
  for (const id of status.activeSupporters) {
    numero.nextConfirmedIds.push(id);
  }
  if (numero.asked && status.reached) {
    advanceTurn(ctx, runtime, true);
  }
}

const TURN_NOT_STARTED_MESSAGE = "Tu turno empieza cuando termine el resultado.";

function guardTurn(ctx: GameRoomContext, sessionId: string): boolean {
  const numero = ctx.state.numero;
  if (numero.subPhase !== "playing") {
    ctx.sendError(sessionId, "INVALID_PHASE", "Ahora no hay un turno en juego.");
    return false;
  }
  if (numero.currentTurnSessionId !== sessionId) {
    ctx.sendError(sessionId, "NOT_YOUR_TURN", "No es tu turno.");
    return false;
  }
  if (numero.turnStartsAt > 0) {
    ctx.sendError(sessionId, "TURN_NOT_STARTED", TURN_NOT_STARTED_MESSAGE);
    return false;
  }
  return true;
}

export function handleAsked(ctx: GameRoomContext, runtime: NumeroRuntime, sessionId: string): void {
  if (!guardTurn(ctx, sessionId)) {
    return;
  }
  if (ctx.state.numero.asked) {
    ctx.sendError(sessionId, "ALREADY_ASKED", "Ya marcaste que preguntaste.");
    return;
  }
  ctx.state.numero.asked = true;
  evaluateNextQuorum(ctx, runtime);
}

export function handleConfirmNext(ctx: GameRoomContext, runtime: NumeroRuntime, sessionId: string): void {
  const numero = ctx.state.numero;
  if (numero.subPhase !== "playing" || !runtime.isParticipant(ctx, sessionId)) {
    ctx.sendError(sessionId, "INVALID_PHASE", "Ahora no puedes confirmar el siguiente turno.");
    return;
  }
  if (numero.turnStartsAt > 0) {
    ctx.sendError(sessionId, "TURN_NOT_STARTED", "El siguiente turno aún no empieza.");
    return;
  }
  if (numero.currentTurnSessionId === sessionId) {
    ctx.sendError(sessionId, "IS_CURRENT_TURN", "No puedes confirmar tu propio turno.");
    return;
  }
  if (!numero.asked) {
    ctx.sendError(sessionId, "NOT_ASKED_YET", "El jugador en turno aún no terminó de preguntar.");
    return;
  }
  runtime.nextQuorum.set(sessionId, true);
  evaluateNextQuorum(ctx, runtime);
}

export function handleGuess(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!guardTurn(ctx, sessionId)) {
    return;
  }
  const numero = ctx.state.numero;
  if (numero.asked) {
    ctx.sendError(sessionId, "ALREADY_ASKED", "Ya preguntaste en este turno; no puedes adivinar.");
    return;
  }
  const guess = payload.number;
  const problem = checkValue(guess, numero.config);
  if (problem !== null || typeof guess !== "number") {
    ctx.sendError(
      sessionId,
      problem === "step" ? "GUESS_NOT_ON_STEP" : "GUESS_OUT_OF_RANGE",
      `Escribe ${describeValidValues(numero.config)}.`,
    );
    return;
  }
  const secret = runtime.numbers.get(sessionId);
  if (!secret) {
    ctx.sendError(sessionId, "NO_NUMBER", "Aún no tienes un número asignado.");
    return;
  }
  numero.attempts.set(sessionId, (numero.attempts.get(sessionId) ?? 0) + 1);
  const correct = guess === secret.value;
  ctx.awardPoints(sessionId, correct ? numero.config.pointsCorrect : -numero.config.pointsWrong);
  numero.lastGuess.seq += 1;
  numero.lastGuess.at = Date.now();
  numero.lastGuess.sessionId = sessionId;
  numero.lastGuess.name = runtime.getName(ctx, sessionId);
  numero.lastGuess.correct = correct;
  numero.lastGuess.value = correct ? -1 : guess;
  if (correct) {
    numero.retiredIds.push(sessionId);
    if (runtime.getPlayerIds(ctx).every((id) => runtime.isRetired(ctx, id))) {
      finishGame(ctx, runtime, "all_guessed");
      return;
    }
  }
  advanceTurn(ctx, runtime, true, RESULT_WINDOW_MS);
}
