import type { NumeroSnapshot, PartyRoomSnapshot } from "../../net/types.ts";

export const NUMERO_GAME_ID = "el-numero";

export type SendGameAction = (
  action: string,
  payload?: Record<string, unknown>,
) => void;

export function formatNumber(value: number): string {
  return value.toLocaleString("es-CR");
}

export const GUESS_NOTICE_MS = 8000;

export function formatRange(numero: NumeroSnapshot): string {
  const { minNumber, maxNumber, step } = numero.config;
  const base = `${formatNumber(minNumber)} – ${formatNumber(maxNumber)}`;
  return step > 1 ? `${base} · paso ${formatNumber(step)}` : base;
}

/** Human description of the valid values, e.g. "entre 500 y 50.000, de 500 en 500". */
export function describeValues(min: number, max: number, step: number): string {
  const base = `entre ${formatNumber(min)} y ${formatNumber(max)}`;
  return step > 1 ? `${base}, de ${formatNumber(step)} en ${formatNumber(step)}` : base;
}

export function isOnStep(value: number, min: number, step: number): boolean {
  return (value - min) % step === 0;
}

/** The latest guess while it is within its 8 s display window (server clock), else null. */
export function activeGuessNotice(
  guess: NumeroSnapshot["lastGuess"],
  serverNow: number,
): NumeroSnapshot["lastGuess"] | null {
  const elapsed = serverNow - guess.at;
  return guess.seq > 0 && guess.at > 0 && elapsed >= 0 && elapsed < GUESS_NOTICE_MS
    ? guess
    : null;
}

export function themeLabelOf(numero: NumeroSnapshot): string {
  if (numero.themeLabel) return numero.themeLabel;
  const { themeId, customLabel } = numero.config;
  if (themeId === "personalizado") return customLabel.trim() || "Personalizado";
  return numero.themes.find((theme) => theme.id === themeId)?.label ?? "Tema";
}

export function minPlayersOf(roomState: PartyRoomSnapshot): number {
  const game = roomState.games.find((item) => item.id === NUMERO_GAME_ID);
  return game?.minPlayers ?? 3;
}

export function nameOf(roomState: PartyRoomSnapshot, id: string): string {
  return roomState.playersById[id]?.name ?? "Jugador";
}

export function isInRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function parseIntegerInput(raw: string): number | null {
  const trimmed = raw.trim();
  return /^-?\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : null;
}

export function endReasonText(reason: NumeroSnapshot["endReason"]): string {
  switch (reason) {
    case "all_guessed":
      return "Todos adivinaron su número.";
    case "max_rounds":
      return "Se alcanzó el máximo de rondas.";
    case "last_chance":
      return "Última oportunidad: el último jugador en juego tuvo su turno final.";
    case "not_enough_players":
      return "No quedaron jugadores suficientes para continuar.";
    default:
      return "La partida terminó.";
  }
}

/** Extra points per unused round on a correct guess (mirrors the server rule). */
export const BONUS_PER_UNUSED_ROUND = 2;

/** Points for a correct guess in `round` (1-based), e.g. 10 + 2 x (5 - 1) = 18. */
export function pointsForRound(pointsCorrect: number, maxRounds: number, round: number): number {
  return pointsCorrect + BONUS_PER_UNUSED_ROUND * Math.max(0, maxRounds - round);
}

/** Formula preview with the current values, e.g. "Ronda 1: +18, Ronda 5: +10". */
export function bonusFormulaText(pointsCorrect: number, maxRounds: number): string {
  const first = `Ronda 1: +${pointsForRound(pointsCorrect, maxRounds, 1)}`;
  if (maxRounds <= 1) return first;
  return `${first}, Ronda ${maxRounds}: +${pointsForRound(pointsCorrect, maxRounds, maxRounds)}`;
}
