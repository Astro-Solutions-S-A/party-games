import type { GameRoomContext } from "../../types.js";
import { IMPOSTOR_CATEGORIES, getPresetCategoryById } from "../categories.js";
import { PresetCategoryInfo } from "../ImpostorState.js";

function parseIntInRange(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  if (value < min || value > max) {
    return null;
  }
  return value;
}

export function initializeCategories(ctx: GameRoomContext): void {
  const impostor = ctx.state.impostor;
  impostor.categories.clear();
  for (const cat of IMPOSTOR_CATEGORIES) {
    const info = new PresetCategoryInfo();
    info.id = cat.id;
    info.name = cat.name;
    info.entryCount = cat.entries.length;
    impostor.categories.push(info);
  }
}

function applyCategoryConfig(
  ctx: GameRoomContext,
  sessionId: string,
  payload: Record<string, unknown>,
): boolean {
  const config = ctx.state.impostor.config;

  if (payload.presetCategoryId !== undefined) {
    if (typeof payload.presetCategoryId !== "string") {
      ctx.sendError(sessionId, "INVALID_CONFIG", "Categoría inválida.");
      return false;
    }
    if (
      payload.presetCategoryId !== "" &&
      !getPresetCategoryById(payload.presetCategoryId)
    ) {
      ctx.sendError(sessionId, "INVALID_CATEGORY", "La categoría seleccionada no existe.");
      return false;
    }
    config.presetCategoryId = payload.presetCategoryId;
  }

  if (payload.presetMode !== undefined) {
    if (payload.presetMode !== "fallback" && payload.presetMode !== "complement") {
      ctx.sendError(
        sessionId,
        "INVALID_CONFIG",
        "El modo de categoría debe ser respaldo o complemento.",
      );
      return false;
    }
    config.presetMode = payload.presetMode;
  }

  return true;
}

interface NumericConfigField {
  key: "pointsNonImpostorWin" | "pointsImpostorWin" | "pointsImpostorSteal" | "impostorWinRemainingCrew";
  min: number;
  max: number;
  errorMessage: string;
}

const NUMERIC_CONFIG_FIELDS: readonly NumericConfigField[] = [
  {
    key: "pointsNonImpostorWin",
    min: 0,
    max: 1000,
    errorMessage: "Los puntos de los inocentes deben ser un número entre 0 y 1000.",
  },
  {
    key: "pointsImpostorWin",
    min: 0,
    max: 1000,
    errorMessage: "Los puntos del impostor deben ser un número entre 0 y 1000.",
  },
  {
    key: "pointsImpostorSteal",
    min: 0,
    max: 1000,
    errorMessage: "Los puntos por robar deben ser un número entre 0 y 1000.",
  },
  {
    key: "impostorWinRemainingCrew",
    min: 1,
    max: 10,
    errorMessage:
      "La condición de victoria del impostor debe ser al menos 1 inocente restante.",
  },
];

function applyPointsConfig(
  ctx: GameRoomContext,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  const config = ctx.state.impostor.config;
  for (const field of NUMERIC_CONFIG_FIELDS) {
    if (payload[field.key] === undefined) {
      continue;
    }
    const parsed = parseIntInRange(payload[field.key], field.min, field.max);
    if (parsed === null) {
      ctx.sendError(sessionId, "INVALID_CONFIG", field.errorMessage);
      return;
    }
    config[field.key] = parsed;
  }
}

export function handleUpdateConfig(
  ctx: GameRoomContext,
  sessionId: string,
  payload: Record<string, unknown>,
): void {
  if (!ctx.isHost(sessionId)) {
    ctx.sendError(
      sessionId,
      "HOST_ONLY",
      "Solo el anfitrión puede modificar la configuración.",
    );
    return;
  }

  const inConfig = ctx.state.phase === "config";
  const inSubmission =
    ctx.state.phase === "round" && ctx.state.impostor.subPhase === "submission";

  if (!inConfig && !inSubmission) {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "No se puede cambiar la configuración en esta fase.",
    );
    return;
  }

  if (!applyCategoryConfig(ctx, sessionId, payload)) {
    return;
  }

  if (inConfig) {
    applyPointsConfig(ctx, sessionId, payload);
  }
}

export function handleStartRoundAction(
  ctx: GameRoomContext,
  sessionId: string,
  onStartRound: () => void,
): void {
  if (!ctx.isHost(sessionId)) {
    ctx.sendError(
      sessionId,
      "HOST_ONLY",
      "Solo el anfitrión puede iniciar la ronda.",
    );
    return;
  }
  if (ctx.state.phase !== "config") {
    ctx.sendError(
      sessionId,
      "INVALID_PHASE",
      "La ronda solo puede iniciarse desde la pantalla de configuración.",
    );
    return;
  }
  onStartRound();
}
