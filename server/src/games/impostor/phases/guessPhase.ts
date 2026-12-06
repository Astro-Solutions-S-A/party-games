import { normalizeText } from "../../shared/utils.js";
import type { GameRoomContext } from "../../types.js";
import type { ImpostorRuntime } from "../ImpostorRuntime.js";
import { finishRound } from "./resultsPhase.js";

function validateImpostorGuessContext(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  notImpostorMessage: string,
): boolean {
  if (ctx.state.phase !== "vote" || ctx.state.impostor.subPhase !== "impostor_guess") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "No estamos en la fase de intento final del impostor.",
    );
    return false;
  }

  if (sessionId !== runtime.impostorSessionId) {
    ctx.sendError(sessionId, "IMPOSTOR_ONLY", notImpostorMessage);
    return false;
  }

  return true;
}

export function handleGuessSecret(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  const valid = validateImpostorGuessContext(
    ctx,
    runtime,
    sessionId,
    "Solo el impostor puede intentar adivinar el secreto.",
  );
  if (!valid) {
    return;
  }

  const rawGuess = typeof payload.guess === "string" ? payload.guess : "";
  const trimmedGuess = rawGuess.trim();
  if (trimmedGuess.length === 0) {
    ctx.sendError(
      sessionId,
      "EMPTY_GUESS",
      "Escribe tu intento para adivinar el secreto.",
    );
    return;
  }

  const correct = normalizeText(trimmedGuess) === normalizeText(runtime.secret);
  if (correct) {
    finishRound(ctx, runtime, {
      winner: "impostor_steal",
      reason:
        "¡El impostor adivinó el secreto en su última oportunidad y robó los puntos!",
      impostorGuess: trimmedGuess,
      impostorGuessCorrect: true,
    });
  } else {
    finishRound(ctx, runtime, {
      winner: "crew",
      reason: "¡El impostor falló su intento! Ganan los inocentes.",
      impostorGuess: trimmedGuess,
      impostorGuessCorrect: false,
    });
  }
}

export function handleSkipGuess(
  ctx: GameRoomContext,
  runtime: ImpostorRuntime,
  sessionId: string,
): void {
  const valid = validateImpostorGuessContext(
    ctx,
    runtime,
    sessionId,
    "Solo el impostor puede rendirse en esta fase.",
  );
  if (!valid) {
    return;
  }

  finishRound(ctx, runtime, {
    winner: "crew",
    reason: "El impostor no intentó adivinar. ¡Ganan los inocentes!",
    impostorGuess: "",
    impostorGuessCorrect: false,
  });
}
