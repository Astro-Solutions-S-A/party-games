import type { OndaPrivateRole, OndaPrivateState } from "./ondaTypes.ts";
import { parseOndaSubPhase } from "./snapshotOnda.ts";

function parseRole(raw: unknown): OndaPrivateRole {
  if (raw === "clue_giver" || raw === "guesser" || raw === "spectator") {
    return raw;
  }
  return "none";
}

function readNullableNumber(raw: unknown): number | null {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

export function parseOndaPrivateState(payload: unknown): OndaPrivateState | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (record.gameId !== "la-onda") return null;

  return {
    gameId: "la-onda",
    subPhase: parseOndaSubPhase(record.subPhase),
    spectator: record.spectator === true,
    role: parseRole(record.role),
    target: readNullableNumber(record.target),
    myLockedGuess: readNullableNumber(record.myLockedGuess),
  };
}
