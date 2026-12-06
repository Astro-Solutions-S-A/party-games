import type { GameRoomContext } from "../../types.js";
import { NumeroThemeInfo } from "../NumeroState.js";
import {
  CUSTOM_THEME_ID,
  LIMITS,
  MAX_CUSTOM_LABEL_LENGTH,
  MAX_RANGE_SPAN,
  NUMERO_THEMES,
  cleanCustomLabel,
  findTheme,
  parseInteger,
  resolveThemeLabel,
} from "../themes.js";

export function initializeThemes(ctx: GameRoomContext): void {
  const numero = ctx.state.numero;
  numero.themes.clear();
  for (const theme of NUMERO_THEMES) {
    const info = new NumeroThemeInfo();
    info.id = theme.id;
    info.label = theme.label;
    info.suggestedMin = theme.suggestedMin;
    info.suggestedMax = theme.suggestedMax;
    numero.themes.push(info);
  }
  refreshThemeLabel(ctx);
}

export function refreshThemeLabel(ctx: GameRoomContext): void {
  const config = ctx.state.numero.config;
  ctx.state.numero.themeLabel = resolveThemeLabel(config.themeId, config.customLabel);
}

interface ConfigDraft {
  themeId: string;
  customLabel: string;
  minNumber: number;
  maxNumber: number;
  pointsCorrect: number;
  pointsWrong: number;
  turnSeconds: number;
  maxRounds: number;
}

type Rejection = { code: string; message: string };

function applyTheme(
  payload: Record<string, unknown>,
  draft: ConfigDraft,
): Rejection | null {
  if (payload.themeId !== undefined) {
    const theme = typeof payload.themeId === "string" ? findTheme(payload.themeId) : undefined;
    if (!theme) {
      return { code: "INVALID_THEME", message: "El tema seleccionado no existe." };
    }
    draft.themeId = theme.id;
    // Suggested range follows the theme unless the host sends an explicit range.
    if (payload.minNumber === undefined) draft.minNumber = theme.suggestedMin;
    if (payload.maxNumber === undefined) draft.maxNumber = theme.suggestedMax;
  }
  if (payload.customLabel !== undefined) {
    const label = cleanCustomLabel(payload.customLabel);
    if (label === null) {
      return {
        code: "INVALID_THEME_LABEL",
        message: `El nombre del tema debe tener entre 1 y ${MAX_CUSTOM_LABEL_LENGTH} caracteres.`,
      };
    }
    draft.customLabel = label;
  }
  return null;
}

const NUMERIC_FIELDS: ReadonlyArray<{
  key: "minNumber" | "maxNumber" | "pointsCorrect" | "pointsWrong" | "turnSeconds" | "maxRounds";
  limits: { min: number; max: number };
  message: string;
}> = [
  {
    key: "minNumber",
    limits: LIMITS.numberBound,
    message: "El número mínimo debe ser un entero entre -1.000.000 y 10.000.000.",
  },
  {
    key: "maxNumber",
    limits: LIMITS.numberBound,
    message: "El número máximo debe ser un entero entre -1.000.000 y 10.000.000.",
  },
  {
    key: "pointsCorrect",
    limits: LIMITS.pointsCorrect,
    message: "Los puntos por acertar deben ser un entero entre 1 y 1000.",
  },
  {
    key: "pointsWrong",
    limits: LIMITS.pointsWrong,
    message: "Los puntos que se restan por fallar deben ser un entero entre 0 y 1000.",
  },
  {
    key: "turnSeconds",
    limits: LIMITS.turnSeconds,
    message: "El tiempo por turno debe ser un entero entre 10 y 300 segundos.",
  },
  {
    key: "maxRounds",
    limits: LIMITS.maxRounds,
    message: "El máximo de rondas debe ser un entero entre 1 y 20.",
  },
];

function applyNumbers(
  payload: Record<string, unknown>,
  draft: ConfigDraft,
): Rejection | null {
  for (const field of NUMERIC_FIELDS) {
    if (payload[field.key] === undefined) {
      continue;
    }
    const parsed = parseInteger(payload[field.key], field.limits);
    if (parsed === null) {
      return { code: "INVALID_CONFIG", message: field.message };
    }
    draft[field.key] = parsed;
  }
  if (draft.minNumber >= draft.maxNumber) {
    return {
      code: "INVALID_RANGE",
      message: "El número mínimo debe ser menor que el máximo.",
    };
  }
  if (draft.maxNumber - draft.minNumber > MAX_RANGE_SPAN) {
    return { code: "INVALID_RANGE", message: "El rango de números es demasiado grande." };
  }
  return null;
}

/** Host-only, config phase only. Atomic: any invalid field rejects the whole update. */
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
  const config = ctx.state.numero.config;
  const draft: ConfigDraft = {
    themeId: config.themeId,
    customLabel: config.customLabel,
    minNumber: config.minNumber,
    maxNumber: config.maxNumber,
    pointsCorrect: config.pointsCorrect,
    pointsWrong: config.pointsWrong,
    turnSeconds: config.turnSeconds,
    maxRounds: config.maxRounds,
  };
  const rejection = applyTheme(payload, draft) ?? applyNumbers(payload, draft);
  if (rejection) {
    ctx.sendError(sessionId, rejection.code, rejection.message);
    return;
  }
  Object.assign(config, draft);
  refreshThemeLabel(ctx);
}

/** Returns an error message when the config cannot start a match, else null. */
export function validateConfigForStart(ctx: GameRoomContext): Rejection | null {
  const config = ctx.state.numero.config;
  if (config.themeId === CUSTOM_THEME_ID && config.customLabel.trim() === "") {
    return {
      code: "INVALID_THEME_LABEL",
      message: "Escribe el nombre del tema personalizado antes de empezar.",
    };
  }
  return null;
}
