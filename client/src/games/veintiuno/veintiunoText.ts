import type {
  PartyRoomSnapshot,
  VeintiunoCardSnapshot,
  VeintiunoEndReason,
  VeintiunoPrivateState,
  VeintiunoStateSnapshot,
} from "../../net/types.ts";

export type SendGameAction = (
  action: string,
  payload?: Record<string, unknown>,
) => void;

/** U+FE0E forces the text glyph so iOS never renders suits as emoji. */
export const SUIT_SYMBOLS: Record<VeintiunoCardSnapshot["suit"], string> = {
  spades: "\u2660\uFE0E",
  hearts: "\u2665\uFE0E",
  diamonds: "\u2666\uFE0E",
  clubs: "\u2663\uFE0E",
};

const SUIT_NAMES: Record<VeintiunoCardSnapshot["suit"], string> = {
  spades: "picas",
  hearts: "corazones",
  diamonds: "diamantes",
  clubs: "tréboles",
};

const RANK_NAMES: Partial<Record<VeintiunoCardSnapshot["rank"], string>> = {
  A: "As",
  J: "Jota",
  Q: "Reina",
  K: "Rey",
};

export function cardLabel(card: VeintiunoCardSnapshot): string {
  return `${RANK_NAMES[card.rank] ?? card.rank} de ${SUIT_NAMES[card.suit]}`;
}

export function signedPoints(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

export function minPlayersOf(roomState: PartyRoomSnapshot): number {
  return roomState.games.find((g) => g.id === "veintiuno")?.minPlayers ?? 3;
}

export function isVeintiunoSpectator(
  game: VeintiunoStateSnapshot,
  mySessionId: string,
  privateState: VeintiunoPrivateState | null,
): boolean {
  if (privateState?.spectator) return true;
  if (game.spectatorIds.includes(mySessionId)) return true;
  return game.playerIds.length > 0 && !game.playerIds.includes(mySessionId);
}

export function endReasonText(reason: VeintiunoEndReason): string {
  if (reason === "rounds_completed") {
    return "Se completaron todas las rondas de la partida.";
  }
  if (reason === "not_enough_players") {
    return "La partida terminó porque no quedaron suficientes jugadores.";
  }
  return "La partida ha finalizado.";
}
