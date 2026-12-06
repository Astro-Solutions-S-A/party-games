import type { NumeroSnapshot, PartyRoomSnapshot } from "../../net/types.ts";

export const NUMERO_GAME_ID = "el-numero";

export type SendGameAction = (
  action: string,
  payload?: Record<string, unknown>,
) => void;

export function formatNumber(value: number): string {
  return value.toLocaleString("es-CR");
}

export function formatRange(numero: NumeroSnapshot): string {
  const { minNumber, maxNumber } = numero.config;
  return `${formatNumber(minNumber)} – ${formatNumber(maxNumber)}`;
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
    case "not_enough_players":
      return "No quedaron jugadores suficientes para continuar.";
    default:
      return "La partida terminó.";
  }
}
