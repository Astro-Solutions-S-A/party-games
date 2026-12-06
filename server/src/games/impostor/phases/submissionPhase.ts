import {
  type EntryBatchResult,
  type InvalidEntry,
  parseEntryBatch,
} from "../../shared/entryParser.js";
import { normalizeText } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import {
  MAX_ENTRIES_PER_PLAYER,
  MAX_ENTRY_LENGTH,
  MAX_ENTRY_WORDS,
} from "../secretSelection.js";
import { beginTurns } from "./turnsPhase.js";

type SubmissionErrorCode =
  | "SUBMISSION_PARTIAL"
  | "ENTRY_INVALID"
  | "ENTRY_DUPLICATE"
  | "ENTRY_LIMIT_REACHED";

export function startSubmissionPhase(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  minPlayers: number,
): void {
  const connectedPlayers = ctx
    .getConnectedPlayers()
    .sort((a, b) => a.joinOrder - b.joinOrder);

  if (connectedPlayers.length < minPlayers) {
    ctx.sendError(
      ctx.state.hostSessionId,
      "MIN_PLAYERS_REQUIRED",
      `Se necesitan al menos ${minPlayers} jugadores conectados para iniciar la ronda.`,
    );
    return;
  }

  runtime.clear();
  ctx.state.impostor.resetRound();
  ctx.state.roundNumber += 1;

  for (const player of connectedPlayers) {
    ctx.state.impostor.roundPlayerIds.push(player.sessionId);
    ctx.state.impostor.submittedCounts.set(player.sessionId, 0);
    runtime.playerNamesSnapshot.set(player.sessionId, player.name);
  }

  ctx.state.impostor.subPhase = "submission";
  ctx.setPhase("round");
  runtime.syncPrivateStateToAllConnected(ctx);
}

function guardSubmissionAccess(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  invalidPhaseMessage: string,
): boolean {
  if (ctx.state.phase !== "round" || ctx.state.impostor.subPhase !== "submission") {
    ctx.sendError(sessionId, "INVALID_PHASE", invalidPhaseMessage);
    return false;
  }
  if (!runtime.isRoundParticipant(ctx, sessionId)) {
    ctx.sendError(sessionId, "NOT_IN_ROUND", "No participas en esta ronda.");
    return false;
  }
  return true;
}

function formatInvalidEntry(item: InvalidEntry): string {
  const reasons: string[] = [];
  if (item.reasons.includes("too_long")) {
    reasons.push(`más de ${MAX_ENTRY_LENGTH} caracteres`);
  }
  if (item.reasons.includes("too_many_words")) {
    reasons.push(`más de ${MAX_ENTRY_WORDS} palabras`);
  }
  return `"${item.text}" (${reasons.join(" y ")})`;
}

function quoteList(items: readonly string[]): string {
  return items.map((item) => `"${item}"`).join(", ");
}

function pickRejectionCode(result: EntryBatchResult): SubmissionErrorCode {
  if (result.accepted.length > 0) {
    return "SUBMISSION_PARTIAL";
  }
  if (result.invalid.length > 0) {
    return "ENTRY_INVALID";
  }
  if (result.overLimit.length > 0 && result.duplicates.length === 0) {
    return "ENTRY_LIMIT_REACHED";
  }
  if (result.duplicates.length > 0 && result.overLimit.length === 0) {
    return "ENTRY_DUPLICATE";
  }
  return "ENTRY_LIMIT_REACHED";
}

function buildSubmissionFeedback(
  result: EntryBatchResult,
): { code: SubmissionErrorCode; message: string } | null {
  const hasRejections =
    result.invalid.length > 0 ||
    result.duplicates.length > 0 ||
    result.overLimit.length > 0;
  if (!hasRejections) {
    return null;
  }

  const parts: string[] = [];
  if (result.accepted.length > 0 || result.overLimit.length > 0) {
    const acceptedText =
      result.accepted.length === 1
        ? "Se aceptó 1 entrada."
        : `Se aceptaron ${result.accepted.length} entradas.`;
    parts.push(acceptedText);
  }

  if (result.invalid.length > 0) {
    const label =
      result.invalid.length === 1
        ? "Rechazada por formato"
        : "Rechazadas por formato";
    parts.push(`${label}: ${result.invalid.map(formatInvalidEntry).join(", ")}.`);
  }

  if (result.duplicates.length > 0) {
    const label =
      result.duplicates.length === 1
        ? "Ya estaba en el pozo"
        : "Ya estaban en el pozo";
    parts.push(`${label}: ${quoteList(result.duplicates)}.`);
  }

  if (result.overLimit.length > 0) {
    const label =
      result.overLimit.length === 1
        ? `Supera el límite de ${MAX_ENTRIES_PER_PLAYER} por jugador`
        : `Superan el límite de ${MAX_ENTRIES_PER_PLAYER} por jugador`;
    parts.push(`${label}: ${quoteList(result.overLimit)}.`);
  }

  return {
    code: pickRejectionCode(result),
    message: parts.join(" "),
  };
}

export function handleSubmitEntry(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (
    !guardSubmissionAccess(
      ctx,
      runtime,
      sessionId,
      "No estamos en la fase de envío de palabras.",
    )
  ) {
    return;
  }

  const rawText = typeof payload.text === "string" ? payload.text : "";
  const currentCount = ctx.state.impostor.submittedCounts.get(sessionId) ?? 0;
  const existingNormalized = new Set(
    runtime.submissions.map((entry) => normalizeText(entry.text)),
  );

  const result = parseEntryBatch(rawText, {
    maxLength: MAX_ENTRY_LENGTH,
    maxWords: MAX_ENTRY_WORDS,
    remainingCapacity: MAX_ENTRIES_PER_PLAYER - currentCount,
    existingNormalized,
  });

  if (result.rawCount === 0) {
    ctx.sendError(
      sessionId,
      "EMPTY_ENTRY",
      "Escribe una palabra o frase antes de enviar.",
    );
    return;
  }

  if (result.accepted.length > 0) {
    for (const text of result.accepted) {
      runtime.submissions.push({ authorSessionId: sessionId, text });
    }
    ctx.state.impostor.submittedCounts.set(
      sessionId,
      currentCount + result.accepted.length,
    );
    ctx.state.impostor.totalPoolEntries = runtime.submissions.length;
    runtime.syncPrivateStateForPlayer(ctx, sessionId);
  }

  const feedback = buildSubmissionFeedback(result);
  if (feedback) {
    ctx.sendError(sessionId, feedback.code, feedback.message);
  }

  if (result.accepted.length > 0) {
    maybeStartTurns(ctx, runtime);
  }
}

export function handleRemoveEntry(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (
    !guardSubmissionAccess(
      ctx,
      runtime,
      sessionId,
      "Solo puedes eliminar entradas durante la fase de envío.",
    )
  ) {
    return;
  }

  const rawText = typeof payload.text === "string" ? payload.text : "";
  const normalizedTarget = normalizeText(rawText);
  const entryIndex =
    normalizedTarget.length === 0
      ? -1
      : runtime.submissions.findIndex(
          (entry) =>
            entry.authorSessionId === sessionId &&
            normalizeText(entry.text) === normalizedTarget,
        );

  if (entryIndex === -1) {
    ctx.sendError(
      sessionId,
      "ENTRY_NOT_FOUND",
      "No se encontró esa entrada entre tus envíos.",
    );
    return;
  }

  runtime.submissions.splice(entryIndex, 1);
  const remainingOwn = runtime.submissions.filter(
    (entry) => entry.authorSessionId === sessionId,
  ).length;
  ctx.state.impostor.submittedCounts.set(sessionId, remainingOwn);
  ctx.state.impostor.totalPoolEntries = runtime.submissions.length;
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
}

export function maybeStartTurns(ctx: GameRoomContext, runtime: ImpostorRuntime): void {
  const impostor = ctx.state.impostor;
  if (impostor.subPhase !== "submission") {
    return;
  }

  const connectedRoundIds = runtime.getConnectedActivePlayerIds(ctx);
  if (connectedRoundIds.length < 2) {
    return;
  }

  const allConnectedSubmitted = connectedRoundIds.every(
    (id) => (impostor.submittedCounts.get(id) ?? 0) >= 1,
  );
  if (!allConnectedSubmitted) {
    return;
  }

  beginTurns(ctx, runtime);
}
