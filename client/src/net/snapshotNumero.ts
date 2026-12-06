import {
  readBoolean,
  readNumber,
  readNumberMap,
  readObjectList,
  readString,
  readStringArray,
} from "./readers.ts";
import type {
  NumeroConfigSnapshot,
  NumeroEndReason,
  NumeroLastGuessSnapshot,
  NumeroResultEntrySnapshot,
  NumeroSnapshot,
  NumeroSubPhase,
  NumeroThemeSnapshot,
} from "./types.ts";

type Raw = Record<string, unknown> | undefined;

function parseSubPhase(raw: unknown): NumeroSubPhase {
  return raw === "assignment" || raw === "playing" || raw === "results"
    ? raw
    : "idle";
}

function parseEndReason(raw: unknown): NumeroEndReason {
  return raw === "all_guessed" ||
    raw === "max_rounds" ||
    raw === "not_enough_players" ||
    raw === "last_chance"
    ? raw
    : "";
}

function extractConfig(raw: Raw): NumeroConfigSnapshot {
  return {
    themeId: readString(raw?.themeId, "edad"),
    customLabel: readString(raw?.customLabel),
    minNumber: readNumber(raw?.minNumber, 1),
    maxNumber: readNumber(raw?.maxNumber, 100),
    step: readNumber(raw?.step, 1),
    pointsCorrect: readNumber(raw?.pointsCorrect, 10),
    pointsWrong: readNumber(raw?.pointsWrong, 5),
    turnSeconds: readNumber(raw?.turnSeconds, 60),
    maxRounds: readNumber(raw?.maxRounds, 5),
    lastChance: readBoolean(raw?.lastChance, true),
  };
}

function extractLastGuess(raw: Raw): NumeroLastGuessSnapshot {
  return {
    seq: readNumber(raw?.seq, 0),
    sessionId: readString(raw?.sessionId),
    name: readString(raw?.name, "Jugador"),
    correct: readBoolean(raw?.correct, false),
    value: readNumber(raw?.value, -1),
    at: readNumber(raw?.at, 0),
  };
}

function extractThemes(raw: unknown): NumeroThemeSnapshot[] {
  return readObjectList(raw).map((item) => ({
    id: readString(item?.id),
    label: readString(item?.label),
    suggestedMin: readNumber(item?.suggestedMin, 1),
    suggestedMax: readNumber(item?.suggestedMax, 100),
    suggestedStep: readNumber(item?.suggestedStep, 1),
    fixedRange: readBoolean(item?.fixedRange, true),
  }));
}

function extractResults(raw: unknown): NumeroResultEntrySnapshot[] {
  return readObjectList(raw).map((item) => ({
    sessionId: readString(item?.sessionId),
    name: readString(item?.name, "Jugador"),
    number: readNumber(item?.number, 0),
    assignerSessionId: readString(item?.assignerSessionId),
    assignerName: readString(item?.assignerName, "Servidor"),
    attempts: readNumber(item?.attempts, 0),
    guessed: readBoolean(item?.guessed, false),
    score: readNumber(item?.score, 0),
    matchPoints: readNumber(item?.matchPoints, 0),
    rank: readNumber(item?.rank, 0),
    basePoints: readNumber(item?.basePoints, 0),
    bonusPoints: readNumber(item?.bonusPoints, 0),
    penaltyPoints: readNumber(item?.penaltyPoints, 0),
    roundGuessed: readNumber(item?.roundGuessed, 0),
  }));
}

export function extractNumero(raw: Raw): NumeroSnapshot {
  return {
    subPhase: parseSubPhase(raw?.subPhase),
    config: extractConfig(raw?.config as Raw),
    themes: extractThemes(raw?.themes),
    themeLabel: readString(raw?.themeLabel),
    possibleValues: readNumber(raw?.possibleValues, 0),
    playerIds: readStringArray(raw?.playerIds),
    submittedIds: readStringArray(raw?.submittedIds),
    totalQuestions: readNumber(raw?.totalQuestions, 0),
    retiredIds: readStringArray(raw?.retiredIds),
    attempts: readNumberMap(raw?.attempts),
    currentTurnSessionId: readString(raw?.currentTurnSessionId),
    turnNumber: readNumber(raw?.turnNumber, 0),
    currentRound: readNumber(raw?.currentRound, 0),
    turnSecondsTotal: readNumber(raw?.turnSecondsTotal, 0),
    turnDeadline: readNumber(raw?.turnDeadline, 0),
    serverTime: readNumber(raw?.serverTime, 0),
    graceDeadline: readNumber(raw?.graceDeadline, 0),
    turnStartsAt: readNumber(raw?.turnStartsAt, 0),
    lastChanceTurn: readBoolean(raw?.lastChanceTurn, false),
    asked: readBoolean(raw?.asked, false),
    nextConfirmedIds: readStringArray(raw?.nextConfirmedIds),
    nextNeeded: readNumber(raw?.nextNeeded, 0),
    lastGuess: extractLastGuess(raw?.lastGuess as Raw),
    endReason: parseEndReason(raw?.endReason),
    results: extractResults(raw?.results),
  };
}

