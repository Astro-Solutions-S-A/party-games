import type { GameRoomContext } from "../../types.js";
import type { OndaRuntime } from "../OndaRuntime.js";
import { revealTurn } from "./revealPhase.js";

export function refreshEligibleGuesserCount(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
): string[] {
  const connected = runtime.getConnectedGuesserIds(ctx);
  ctx.state.onda.eligibleGuesserCount = connected.length;
  return connected;
}

/**
 * Checks whether all connected eligible guessers have locked in their position.
 * Disconnected guessers are excluded from the check (ADR-014).
 */
export function maybeRevealTurn(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  onRevealEnd: () => void,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "guessing") {
    return;
  }
  const connectedGuessers = refreshEligibleGuesserCount(ctx, runtime);
  if (
    connectedGuessers.length > 0 &&
    connectedGuessers.every((id) => runtime.lockedGuesses.has(id))
  ) {
    revealTurn(ctx, runtime, onRevealEnd);
  }
}

export function handleLockGuess(
  ctx: GameRoomContext,
  runtime: OndaRuntime,
  sessionId: string,
  payload: Record<string, unknown>,
  onRevealEnd: () => void,
): void {
  const onda = ctx.state.onda;
  if (onda.subPhase !== "guessing") {
    ctx.sendError(sessionId, "INVALID_PHASE", "Ahora no se puede fijar una posición.");
    return;
  }
  if (!runtime.isParticipant(ctx, sessionId)) {
    ctx.sendError(
      sessionId,
      "SPECTATOR_CANNOT_PLAY",
      "Los espectadores no pueden participar hasta la próxima partida.",
    );
    return;
  }
  if (onda.clueGiverSessionId === sessionId) {
    ctx.sendError(
      sessionId,
      "CLUE_GIVER_CANNOT_GUESS",
      "Quien da la pista no puede adivinar en su propio turno.",
    );
    return;
  }
  if (runtime.lockedGuesses.has(sessionId)) {
    ctx.sendError(sessionId, "ALREADY_LOCKED", "Ya fijaste tu posición en este turno.");
    return;
  }

  const value = payload.value;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100) {
    ctx.sendError(
      sessionId,
      "INVALID_GUESS",
      "La posición debe ser un número entero entre 0 y 100.",
    );
    return;
  }

  runtime.lockedGuesses.set(sessionId, value);
  onda.lockedGuesserIds.push(sessionId);
  runtime.syncPrivateStateForPlayer(ctx, sessionId);
  maybeRevealTurn(ctx, runtime, onRevealEnd);
}
