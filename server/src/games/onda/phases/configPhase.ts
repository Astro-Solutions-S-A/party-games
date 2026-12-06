import type { GameRoomContext } from "../../types.js";

export const ONDA_ROUNDS_MIN = 1;
export const ONDA_ROUNDS_MAX = 5;
export const ONDA_DEFAULT_ROUNDS = 2;

export const ONDA_TURN_SECONDS_MIN = 30;
export const ONDA_TURN_SECONDS_MAX = 300;
export const ONDA_DEFAULT_TURN_SECONDS = 90;

interface ConfigDraft {
  rounds: number;
  turnSeconds: number;
}

function parseIntInRange(raw: unknown, min: number, max: number): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) {
    return null;
  }
  if (raw < min || raw > max) {
    return null;
  }
  return raw;
}

/**
 * Host-only config update during "config" phase. Atomic: any invalid field rejects the update.
 */
export function handleUpdateConfig(
  ctx: GameRoomContext,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!ctx.isHost(sessionId)) {
    ctx.sendError(sessionId, "HOST_ONLY", "Solo el anfitrión puede modificar la configuración.");
    return;
  }
  if (ctx.state.phase !== "config") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "No se puede cambiar la configuración en esta fase.",
    );
    return;
  }

  const config = ctx.state.onda.config;
  const draft: ConfigDraft = {
    rounds: config.rounds,
    turnSeconds: config.turnSeconds,
  };

  if (payload.rounds !== undefined) {
    const parsed = parseIntInRange(payload.rounds, ONDA_ROUNDS_MIN, ONDA_ROUNDS_MAX);
    if (parsed === null) {
      ctx.sendError(
        sessionId,
        "INVALID_CONFIG",
        `Las rondas deben ser un entero entre ${ONDA_ROUNDS_MIN} y ${ONDA_ROUNDS_MAX}.`,
      );
      return;
    }
    draft.rounds = parsed;
  }

  if (payload.turnSeconds !== undefined) {
    const parsed = parseIntInRange(
      payload.turnSeconds,
      ONDA_TURN_SECONDS_MIN,
      ONDA_TURN_SECONDS_MAX,
    );
    if (parsed === null) {
      ctx.sendError(
        sessionId,
        "INVALID_CONFIG",
        `El tiempo por turno debe ser un entero entre ${ONDA_TURN_SECONDS_MIN} y ${ONDA_TURN_SECONDS_MAX} segundos.`,
      );
      return;
    }
    draft.turnSeconds = parsed;
  }

  config.rounds = draft.rounds;
  config.turnSeconds = draft.turnSeconds;
}
