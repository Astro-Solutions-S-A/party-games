import { normalizeText } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import { MAX_ENTRIES_PER_PLAYER, MAX_ENTRY_LENGTH } from "../secretSelection.js";
import { beginTurns } from "./turnsPhase.js";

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

function validateSubmissionText(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): string | null {
  const rawText = typeof payload.text === "string" ? payload.text : "";
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    ctx.sendError(
      sessionId,
      "EMPTY_ENTRY",
      "Escribe una palabra o frase antes de enviar.",
    );
    return null;
  }
  if (trimmed.length > MAX_ENTRY_LENGTH) {
    ctx.sendError(
      sessionId,
      "ENTRY_TOO_LONG",
      `La entrada no puede superar los ${MAX_ENTRY_LENGTH} caracteres.`,
    );
    return null;
  }

  const currentCount = ctx.state.impostor.submittedCounts.get(sessionId) ?? 0;
  if (currentCount >= MAX_ENTRIES_PER_PLAYER) {
    ctx.sendError(
      sessionId,
      "MAX_ENTRIES_REACHED",
      `Ya enviaste el máximo de ${MAX_ENTRIES_PER_PLAYER} entradas en esta ronda.`,
    );
    return null;
  }

  const normalized = normalizeText(trimmed);
  const duplicateOwn = runtime.submissions.some(
    (entry) =>
      entry.authorSessionId === sessionId && normalizeText(entry.text) === normalized,
  );
  if (duplicateOwn) {
    ctx.sendError(
      sessionId,
      "DUPLICATE_ENTRY",
      "Ya enviaste esa misma entrada en esta ronda.",
    );
    return null;
  }

  return trimmed;
}

export function handleSubmitEntry(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (ctx.state.phase !== "round" || ctx.state.impostor.subPhase !== "submission") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "No estamos en la fase de envío de palabras.",
    );
    return;
  }

  if (!runtime.isRoundParticipant(ctx, sessionId)) {
    ctx.sendError(sessionId, "NOT_IN_ROUND", "No participas en esta ronda.");
    return;
  }

  const trimmed = validateSubmissionText(ctx, runtime, sessionId, payload);
  if (trimmed === null) {
    return;
  }

  const currentCount = ctx.state.impostor.submittedCounts.get(sessionId) ?? 0;
  runtime.submissions.push({ authorSessionId: sessionId, text: trimmed });
  ctx.state.impostor.submittedCounts.set(sessionId, currentCount + 1);
  ctx.state.impostor.totalPoolEntries = runtime.submissions.length;

  runtime.syncPrivateStateForPlayer(ctx, sessionId);
  maybeStartTurns(ctx, runtime);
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
