import type { GameRoomContext } from "../../types.js";
import {
  VEINTIUNO_DRAW_SECONDS,
  VEINTIUNO_ROUNDS,
  VEINTIUNO_VOTE_SECONDS,
} from "../constants.js";

const FIELDS = [
  { key: "rounds", range: VEINTIUNO_ROUNDS, label: "Las rondas deben ser un entero", unit: "" },
  {
    key: "drawSeconds",
    range: VEINTIUNO_DRAW_SECONDS,
    label: "El tiempo para pedir debe ser un entero",
    unit: " segundos",
  },
  {
    key: "voteSeconds",
    range: VEINTIUNO_VOTE_SECONDS,
    label: "El tiempo para votar debe ser un entero",
    unit: " segundos",
  },
] as const;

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
    ctx.sendError(sessionId, "INVALID_PHASE", "No se puede cambiar la configuración en esta fase.");
    return;
  }

  const config = ctx.state.veintiuno.config;
  const draft = {
    rounds: config.rounds,
    drawSeconds: config.drawSeconds,
    voteSeconds: config.voteSeconds,
  };

  for (const { key, range, label, unit } of FIELDS) {
    const raw = payload[key];
    if (raw === undefined) {
      continue;
    }
    if (typeof raw !== "number" || !Number.isInteger(raw) || raw < range.min || raw > range.max) {
      ctx.sendError(
        sessionId,
        "INVALID_CONFIG",
        `${label} entre ${range.min} y ${range.max}${unit}.`,
      );
      return;
    }
    draft[key] = raw;
  }

  config.rounds = draft.rounds;
  config.drawSeconds = draft.drawSeconds;
  config.voteSeconds = draft.voteSeconds;
}
