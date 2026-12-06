import type {
  NumeroNumberEntry,
  NumeroPrivateState,
  NumeroSubPhase,
} from "./types.ts";

function parseSubPhase(raw: unknown): NumeroSubPhase {
  return raw === "assignment" || raw === "playing" || raw === "results"
    ? raw
    : "idle";
}

function stringList(raw: unknown): string[] | undefined {
  return Array.isArray(raw)
    ? raw.filter((item): item is string => typeof item === "string")
    : undefined;
}

function numberEntries(raw: unknown): NumeroNumberEntry[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: NumeroNumberEntry[] = [];
  for (const item of raw) {
    const entry = item as Record<string, unknown> | null;
    if (entry && typeof entry.number === "number") {
      out.push({
        sessionId: typeof entry.sessionId === "string" ? entry.sessionId : "",
        name: typeof entry.name === "string" ? entry.name : "Jugador",
        number: entry.number,
      });
    }
  }
  return out;
}

export function parseNumeroPrivateState(
  payload: unknown,
): NumeroPrivateState | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (record.gameId !== "el-numero") return null;

  return {
    gameId: "el-numero",
    subPhase: parseSubPhase(record.subPhase),
    spectator:
      typeof record.spectator === "boolean" ? record.spectator : undefined,
    targetSessionId:
      typeof record.targetSessionId === "string"
        ? record.targetSessionId
        : undefined,
    targetName:
      typeof record.targetName === "string" ? record.targetName : undefined,
    submitted:
      typeof record.submitted === "boolean" ? record.submitted : undefined,
    submittedNumber:
      typeof record.submittedNumber === "number"
        ? record.submittedNumber
        : null,
    myQuestions: stringList(record.myQuestions),
    numbers: numberEntries(record.numbers),
    retired: typeof record.retired === "boolean" ? record.retired : undefined,
    isMyTurn:
      typeof record.isMyTurn === "boolean" ? record.isMyTurn : undefined,
    suggestions: stringList(record.suggestions),
  };
}
