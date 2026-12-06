import type {
  OndaEndReason,
  OndaPrivateState,
  OndaStateSnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";

export type SendGameAction = (
  action: string,
  payload?: Record<string, unknown>,
) => void;

export function nameOf(roomState: PartyRoomSnapshot, sessionId: string): string {
  return roomState.playersById[sessionId]?.name ?? "Jugador";
}

export function minPlayersOf(roomState: PartyRoomSnapshot): number {
  return roomState.games.find((g) => g.id === "la-onda")?.minPlayers ?? 3;
}

export function isOndaSpectator(
  onda: OndaStateSnapshot,
  mySessionId: string,
  privateState: OndaPrivateState | null,
): boolean {
  if (privateState?.spectator) return true;
  if (onda.spectatorIds.includes(mySessionId)) return true;
  return onda.playerIds.length > 0 && !onda.playerIds.includes(mySessionId);
}

export function countConnectedLocked(roomState: PartyRoomSnapshot): number {
  const { onda, playersById } = roomState;
  return onda.lockedGuesserIds.filter(
    (id) => id !== onda.clueGiverSessionId && Boolean(playersById[id]?.connected),
  ).length;
}

export function endReasonText(reason: OndaEndReason): string {
  if (reason === "rounds_completed") {
    return "Se completaron todas las rondas de la partida.";
  }
  if (reason === "not_enough_players") {
    return "La partida terminó porque quedaron menos de 2 jugadores.";
  }
  return "La partida ha finalizado.";
}
