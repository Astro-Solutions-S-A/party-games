import { type EntryBatchResult, parseEntryBatch } from "../../shared/entryParser.js";
import { normalizeText } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import { buildDerangement } from "../derangement.js";
import type { NumeroRuntime } from "../NumeroRuntime.js";
import { checkValue, describeValidValues } from "../themes.js";
import { validateConfigForStart, refreshThemeLabel } from "./configPhase.js";
import { beginPlay } from "./playPhase.js";

/** Question pool limits: 120 chars, at most 30 words, 10 questions per player. */
export const MAX_QUESTION_LENGTH = 120;
export const MAX_QUESTION_WORDS = 30;
export const MAX_QUESTIONS_PER_PLAYER = 10;

export function startAssignmentPhase(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  minPlayers: number,
): void {
  const players = ctx.getConnectedPlayers().sort((a, b) => a.joinOrder - b.joinOrder);
  if (players.length < minPlayers) {
    ctx.sendError(
      ctx.state.hostSessionId,
      "MIN_PLAYERS_REQUIRED",
      `Se necesitan al menos ${minPlayers} jugadores conectados para iniciar la partida.`,
    );
    return;
  }
  const invalid = validateConfigForStart(ctx);
  if (invalid) {
    ctx.sendError(ctx.state.hostSessionId, invalid.code, invalid.message);
    return;
  }

  runtime.clear();
  ctx.state.numero.resetRound();
  ctx.state.roundNumber += 1;
  for (const player of players) {
    ctx.state.numero.playerIds.push(player.sessionId);
    runtime.names.set(player.sessionId, player.name);
    runtime.matchPoints.set(player.sessionId, 0);
  }
  runtime.assignments = buildDerangement(
    players.map((p) => p.sessionId),
    ctx.random,
  );
  refreshThemeLabel(ctx);
  ctx.state.numero.subPhase = "assignment";
  ctx.setPhase("round");
  runtime.syncPrivateStateToAllConnected(ctx);
}

function guard(ctx: GameRoomContext, runtime: NumeroRuntime, sessionId: string): boolean {
  if (ctx.state.phase !== "round" || ctx.state.numero.subPhase !== "assignment") {
    ctx.sendError(sessionId, "INVALID_PHASE", "Ahora no se pueden asignar números.");
    return false;
  }
  if (!runtime.isParticipant(ctx, sessionId)) {
    ctx.sendError(sessionId, "NOT_IN_ROUND", "No participas en esta partida.");
    return false;
  }
  return true;
}

export function handleSubmitNumber(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!guard(ctx, runtime, sessionId)) {
    return;
  }
  const numero = ctx.state.numero;
  const targetId = runtime.assignments.get(sessionId);
  if (!targetId) {
    ctx.sendError(sessionId, "NO_TARGET", "No tienes a quién asignarle un número.");
    return;
  }
  const value = payload.number;
  const problem = checkValue(value, numero.config);
  if (problem !== null || typeof value !== "number") {
    ctx.sendError(
      sessionId,
      problem === "step" ? "NUMBER_NOT_ON_STEP" : "NUMBER_OUT_OF_RANGE",
      `El número debe ser ${describeValidValues(numero.config)}.`,
    );
    return;
  }
  // Editable until the phase closes: the latest value wins, readiness is unaffected.
  runtime.numbers.set(targetId, { value, assignerId: sessionId });
  if (!numero.submittedIds.includes(sessionId)) {
    numero.submittedIds.push(sessionId);
  }
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
  maybeStartPlay(ctx, runtime);
}

function buildFeedback(result: EntryBatchResult): { code: string; message: string } | null {
  const rejected = result.invalid.length + result.duplicates.length + result.overLimit.length;
  if (rejected === 0) {
    return null;
  }
  const parts: string[] = [];
  if (result.accepted.length > 0) parts.push(`Se aceptaron ${result.accepted.length}.`);
  if (result.invalid.length > 0) {
    parts.push(
      `Rechazadas por formato (máx. ${MAX_QUESTION_LENGTH} caracteres y ${MAX_QUESTION_WORDS} palabras): ${result.invalid
        .map((i) => `"${i.text}"`)
        .join(", ")}.`,
    );
  }
  if (result.duplicates.length > 0) {
    parts.push(`Ya estaban en el pozo: ${result.duplicates.map((d) => `"${d}"`).join(", ")}.`);
  }
  if (result.overLimit.length > 0) {
    parts.push(`Máximo ${MAX_QUESTIONS_PER_PLAYER} preguntas por jugador.`);
  }
  let code = "QUESTION_LIMIT_REACHED";
  if (result.accepted.length > 0) code = "SUBMISSION_PARTIAL";
  else if (result.invalid.length > 0) code = "QUESTION_INVALID";
  else if (result.overLimit.length === 0) code = "QUESTION_DUPLICATE";
  return { code, message: parts.join(" ") };
}

export function handleSubmitQuestions(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!guard(ctx, runtime, sessionId)) {
    return;
  }
  const text = typeof payload.text === "string" ? payload.text : "";
  const mine = runtime.questions.filter((q) => q.authorSessionId === sessionId).length;
  const result = parseEntryBatch(text, {
    maxLength: MAX_QUESTION_LENGTH,
    maxWords: MAX_QUESTION_WORDS,
    remainingCapacity: MAX_QUESTIONS_PER_PLAYER - mine,
    existingNormalized: new Set(runtime.questions.map((q) => normalizeText(q.text))),
  });
  for (const accepted of result.accepted) {
    runtime.questions.push({ authorSessionId: sessionId, text: accepted });
  }
  ctx.state.numero.totalQuestions = runtime.questions.length;
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
  const feedback = buildFeedback(result);
  if (feedback) {
    ctx.sendError(sessionId, feedback.code, feedback.message);
  } else if (result.rawCount === 0) {
    ctx.sendError(sessionId, "QUESTION_INVALID", "Escribe al menos una pregunta.");
  }
}

export function handleRemoveQuestion(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!guard(ctx, runtime, sessionId)) {
    return;
  }
  const target = typeof payload.text === "string" ? normalizeText(payload.text) : "";
  const idx = runtime.questions.findIndex(
    (q) => q.authorSessionId === sessionId && normalizeText(q.text) === target,
  );
  if (idx === -1) {
    ctx.sendError(sessionId, "QUESTION_NOT_FOUND", "No se encontró esa pregunta.");
    return;
  }
  runtime.questions.splice(idx, 1);
  ctx.state.numero.totalQuestions = runtime.questions.length;
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
}

/** Starts play once every CONNECTED participant has submitted their number. */
export function maybeStartPlay(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const numero = ctx.state.numero;
  if (numero.subPhase !== "assignment") {
    return;
  }
  const connected = runtime.getPlayerIds(ctx).filter((id) => ctx.isPlayerConnected(id));
  if (connected.length === 0 || !connected.every((id) => numero.submittedIds.includes(id))) {
    return;
  }
  beginPlay(ctx, runtime);
}

/** Re-links the derangement when a player leaves during assignment. */
export function removePlayerFromAssignment(
  ctx: GameRoomContext,
  runtime: NumeroRuntime,
  sessionId: string,
): void {
  const numero = ctx.state.numero;
  const leaverTarget = runtime.assignments.get(sessionId);
  runtime.assignments.delete(sessionId);
  for (const [assigner, target] of runtime.assignments.entries()) {
    if (target === sessionId && leaverTarget) {
      // Contract the cycle: whoever assigned to the leaver now assigns to the leaver's target.
      runtime.assignments.set(assigner, leaverTarget);
      const idx = numero.submittedIds.indexOf(assigner);
      if (idx !== -1) numero.submittedIds.splice(idx, 1);
    }
  }
  const submittedIdx = numero.submittedIds.indexOf(sessionId);
  if (submittedIdx !== -1) numero.submittedIds.splice(submittedIdx, 1);
  const playerIdx = numero.playerIds.indexOf(sessionId);
  if (playerIdx !== -1) numero.playerIds.splice(playerIdx, 1);
  runtime.numbers.delete(sessionId);
  runtime.matchPoints.delete(sessionId);
  runtime.syncPrivateStateToAllConnected(ctx);
}
