import { parseVeintiunoCard, parseVeintiunoSubPhase } from "./snapshotVeintiuno.ts";
import type { VeintiunoPrivateState } from "./veintiunoTypes.ts";

export function parseVeintiunoPrivateState(
  payload: unknown,
): VeintiunoPrivateState | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (record.gameId !== "veintiuno") return null;
  const hidden = record.hiddenCard as Record<string, unknown> | null | undefined;

  return {
    gameId: "veintiuno",
    subPhase: parseVeintiunoSubPhase(record.subPhase),
    spectator: record.spectator === true,
    hiddenCard: parseVeintiunoCard(hidden?.rank, hidden?.suit),
    total:
      typeof record.total === "number" && Number.isFinite(record.total)
        ? record.total
        : null,
    isOver: record.isOver === true,
    myVote:
      record.myVote === "over" || record.myVote === "not_over"
        ? record.myVote
        : null,
  };
}
