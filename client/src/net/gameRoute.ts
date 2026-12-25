import type { PartyRoomSnapshot } from "./types.ts";

export type GameRoute =
  | "lobby"
  | "syncing"
  | "impostor"
  | "el-numero"
  | "la-onda"
  | "veintiuno"
  | "unavailable";

/**
 * Decides which screen a room snapshot maps to. "unavailable" is only returned
 * when the server's selectedGameId was decoded and is not a known game.
 */
export function resolveGameRoute(
  snapshot: Pick<PartyRoomSnapshot, "phase" | "selectedGameId" | "synced">,
): GameRoute {
  if (snapshot.phase === "lobby") return "lobby";
  if (!snapshot.synced) return "syncing";
  switch (snapshot.selectedGameId) {
    case "impostor":
    case "el-numero":
    case "la-onda":
    case "veintiuno":
      return snapshot.selectedGameId;
    default:
      return "unavailable";
  }
}
