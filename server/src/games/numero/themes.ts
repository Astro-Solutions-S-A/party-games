import { normalizeText } from "../shared/utils.js";

export interface NumeroTheme {
  readonly id: string;
  readonly label: string;
  readonly suggestedMin: number;
  readonly suggestedMax: number;
}

export const CUSTOM_THEME_ID = "personalizado";

export const NUMERO_THEMES: readonly NumeroTheme[] = [
  { id: "edad", label: "Edad", suggestedMin: 1, suggestedMax: 100 },
  { id: "precio-colones", label: "Precio en colones", suggestedMin: 500, suggestedMax: 50000 },
  { id: "nota", label: "Nota del 1 al 10", suggestedMin: 1, suggestedMax: 10 },
  { id: CUSTOM_THEME_ID, label: "Personalizado", suggestedMin: 1, suggestedMax: 100 },
];

export const MAX_CUSTOM_LABEL_LENGTH = 40;

export interface NumeroConfigLimits {
  readonly min: number;
  readonly max: number;
}

export const LIMITS = {
  numberBound: { min: -1_000_000, max: 10_000_000 },
  pointsCorrect: { min: 1, max: 1000 },
  pointsWrong: { min: 0, max: 1000 },
  turnSeconds: { min: 10, max: 300 },
  maxRounds: { min: 1, max: 20 },
} as const;

export const MAX_RANGE_SPAN = 10_000_000;

export function findTheme(id: string): NumeroTheme | undefined {
  return NUMERO_THEMES.find((theme) => theme.id === id);
}

export function resolveThemeLabel(themeId: string, customLabel: string): string {
  if (themeId === CUSTOM_THEME_ID) {
    const trimmed = customLabel.trim();
    return trimmed.length > 0 ? trimmed : "Personalizado";
  }
  return findTheme(themeId)?.label ?? "";
}

export function cleanCustomLabel(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0 || cleaned.length > MAX_CUSTOM_LABEL_LENGTH) {
    return null;
  }
  return normalizeText(cleaned).length === 0 ? null : cleaned;
}

export function parseInteger(value: unknown, limits: NumeroConfigLimits): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  return value < limits.min || value > limits.max ? null : value;
}
