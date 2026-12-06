import {
  readBoolean,
  readNumber,
  readObjectList,
  readString,
  readStringArray,
} from "./readers.ts";
import type {
  OndaBestGuessSnapshot,
  OndaConfigSnapshot,
  OndaEndReason,
  OndaResultEntrySnapshot,
  OndaResultSnapshot,
  OndaRevealGuessSnapshot,
  OndaRevealSnapshot,
  OndaStateSnapshot,
  OndaSubPhase,
} from "./ondaTypes.ts";

type Raw = Record<string, unknown> | undefined;

export function parseOndaSubPhase(raw: unknown): OndaSubPhase {
  switch (raw) {
    case "config":
    case "clue":
    case "guessing":
    case "reveal":
    case "results":
      return raw;
    default:
      return "idle";
  }
}

function parseEndReason(raw: unknown): OndaEndReason {
  return raw === "rounds_completed" || raw === "not_enough_players" ? raw : "";
}

function extractConfig(raw: Raw): OndaConfigSnapshot {
  return {
    rounds: readNumber(raw?.rounds, 2),
    turnSeconds: readNumber(raw?.turnSeconds, 90),
  };
}

function extractRevealGuesses(raw: unknown): OndaRevealGuessSnapshot[] {
  return readObjectList(raw).map((item) => ({
    sessionId: readString(item?.sessionId),
    name: readString(item?.name, "Jugador"),
    guess: readNumber(item?.guess, -1),
    locked: readBoolean(item?.locked, false),
    distance: readNumber(item?.distance, -1),
    points: readNumber(item?.points, 0),
  }));
}

function extractReveal(raw: Raw): OndaRevealSnapshot {
  return {
    spectrumLeft: readString(raw?.spectrumLeft),
    spectrumRight: readString(raw?.spectrumRight),
    target: readNumber(raw?.target, -1),
    clueGiverSessionId: readString(raw?.clueGiverSessionId),
    clueGiverName: readString(raw?.clueGiverName),
    clueGiverPoints: readNumber(raw?.clueGiverPoints, 0),
    guesses: extractRevealGuesses(raw?.guesses),
  };
}

function extractBestGuess(raw: Raw): OndaBestGuessSnapshot {
  return {
    hasBest: readBoolean(raw?.hasBest, false),
    playerSessionId: readString(raw?.playerSessionId),
    playerName: readString(raw?.playerName),
    spectrumLeft: readString(raw?.spectrumLeft),
    spectrumRight: readString(raw?.spectrumRight),
    target: readNumber(raw?.target, -1),
    guess: readNumber(raw?.guess, -1),
    distance: readNumber(raw?.distance, -1),
    points: readNumber(raw?.points, 0),
  };
}

function extractResultEntries(raw: unknown): OndaResultEntrySnapshot[] {
  return readObjectList(raw).map((item) => ({
    sessionId: readString(item?.sessionId),
    name: readString(item?.name, "Jugador"),
    totalPoints: readNumber(item?.totalPoints, 0),
    matchPoints: readNumber(item?.matchPoints, 0),
    rank: readNumber(item?.rank, 0),
  }));
}

function extractResult(raw: Raw): OndaResultSnapshot {
  return {
    reason: parseEndReason(raw?.reason),
    entries: extractResultEntries(raw?.entries),
    bestGuess: extractBestGuess(raw?.bestGuess as Raw),
  };
}

export function extractOnda(raw: Raw): OndaStateSnapshot {
  return {
    subPhase: parseOndaSubPhase(raw?.subPhase),
    config: extractConfig(raw?.config as Raw),
    currentRound: readNumber(raw?.currentRound, 0),
    totalRounds: readNumber(raw?.totalRounds, 0),
    turnNumber: readNumber(raw?.turnNumber, 0),
    playerIds: readStringArray(raw?.playerIds),
    spectatorIds: readStringArray(raw?.spectatorIds),
    clueGiverSessionId: readString(raw?.clueGiverSessionId),
    spectrumLeft: readString(raw?.spectrumLeft),
    spectrumRight: readString(raw?.spectrumRight),
    redrawUsed: readBoolean(raw?.redrawUsed, false),
    turnSecondsTotal: readNumber(raw?.turnSecondsTotal, 0),
    turnDeadline: readNumber(raw?.turnDeadline, 0),
    turnStartsAt: readNumber(raw?.turnStartsAt, 0),
    serverTime: readNumber(raw?.serverTime, 0),
    graceDeadline: readNumber(raw?.graceDeadline, 0),
    lockedGuesserIds: readStringArray(raw?.lockedGuesserIds),
    eligibleGuesserCount: readNumber(raw?.eligibleGuesserCount, 0),
    lastReveal: extractReveal(raw?.lastReveal as Raw),
    result: extractResult(raw?.result as Raw),
  };
}
