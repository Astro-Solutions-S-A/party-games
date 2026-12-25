import {
  readBoolean,
  readNumber,
  readObjectList,
  readString,
  readStringArray,
} from "./readers.ts";
import type {
  VeintiunoCardSnapshot,
  VeintiunoConfigSnapshot,
  VeintiunoEndReason,
  VeintiunoHandSnapshot,
  VeintiunoRank,
  VeintiunoResultSnapshot,
  VeintiunoRevealKind,
  VeintiunoRevealSnapshot,
  VeintiunoStateSnapshot,
  VeintiunoSubPhase,
  VeintiunoSuit,
} from "./veintiunoTypes.ts";

type Raw = Record<string, unknown> | undefined;

const RANKS: readonly string[] = [
  "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];
const SUITS: readonly string[] = ["spades", "hearts", "diamonds", "clubs"];

export function parseVeintiunoSubPhase(raw: unknown): VeintiunoSubPhase {
  switch (raw) {
    case "config":
    case "drawing":
    case "voting":
    case "reveal":
    case "results":
      return raw;
    default:
      return "idle";
  }
}

export function parseVeintiunoCard(
  rank: unknown,
  suit: unknown,
): VeintiunoCardSnapshot | null {
  if (typeof rank !== "string" || !RANKS.includes(rank)) return null;
  if (typeof suit !== "string" || !SUITS.includes(suit)) return null;
  return { rank: rank as VeintiunoRank, suit: suit as VeintiunoSuit };
}

function parseEndReason(raw: unknown): VeintiunoEndReason {
  return raw === "rounds_completed" || raw === "not_enough_players" ? raw : "";
}

function parseRevealKind(raw: unknown): VeintiunoRevealKind {
  return raw === "public_over" || raw === "safe" ? raw : "voted";
}

function extractConfig(raw: Raw): VeintiunoConfigSnapshot {
  return {
    rounds: readNumber(raw?.rounds, 3),
    drawSeconds: readNumber(raw?.drawSeconds, 30),
    voteSeconds: readNumber(raw?.voteSeconds, 15),
  };
}

function extractCards(raw: unknown): VeintiunoCardSnapshot[] {
  return readObjectList(raw).flatMap((item) => {
    const card = parseVeintiunoCard(item?.rank, item?.suit);
    return card ? [card] : [];
  });
}

function extractHands(raw: unknown): VeintiunoHandSnapshot[] {
  return readObjectList(raw).map((item) => ({
    sessionId: readString(item?.sessionId),
    name: readString(item?.name, "Jugador"),
    cards: extractCards(item?.cards),
    visibleSum: readNumber(item?.visibleSum, 0),
    stood: readBoolean(item?.stood, false),
    resolved: readBoolean(item?.resolved, false),
  }));
}

function extractReveal(raw: Raw): VeintiunoRevealSnapshot {
  return {
    sessionId: readString(raw?.sessionId),
    name: readString(raw?.name, "Jugador"),
    kind: parseRevealKind(raw?.kind),
    hiddenCard: parseVeintiunoCard(raw?.hiddenRank, raw?.hiddenSuit),
    total: readNumber(raw?.total, 0),
    isOver: readBoolean(raw?.isOver, false),
    tableSaidOver: readBoolean(raw?.tableSaidOver, false),
    handPoints: readNumber(raw?.handPoints, 0),
    votes: readObjectList(raw?.votes).map((item) => ({
      sessionId: readString(item?.sessionId),
      name: readString(item?.name, "Jugador"),
      saidOver: readBoolean(item?.saidOver, false),
      correct: readBoolean(item?.correct, false),
      points: readNumber(item?.points, 0),
    })),
  };
}

function extractResult(raw: Raw): VeintiunoResultSnapshot {
  return {
    reason: parseEndReason(raw?.reason),
    entries: readObjectList(raw?.entries).map((item) => ({
      sessionId: readString(item?.sessionId),
      name: readString(item?.name, "Jugador"),
      totalPoints: readNumber(item?.totalPoints, 0),
      matchPoints: readNumber(item?.matchPoints, 0),
      rank: readNumber(item?.rank, 0),
    })),
  };
}

export function extractVeintiuno(raw: Raw): VeintiunoStateSnapshot {
  return {
    subPhase: parseVeintiunoSubPhase(raw?.subPhase),
    config: extractConfig(raw?.config as Raw),
    currentRound: readNumber(raw?.currentRound, 0),
    totalRounds: readNumber(raw?.totalRounds, 0),
    turnNumber: readNumber(raw?.turnNumber, 0),
    playerIds: readStringArray(raw?.playerIds),
    spectatorIds: readStringArray(raw?.spectatorIds),
    hands: extractHands(raw?.hands),
    judgedSessionId: readString(raw?.judgedSessionId),
    resolutionIndex: readNumber(raw?.resolutionIndex, 0),
    resolutionTotal: readNumber(raw?.resolutionTotal, 0),
    votesCast: readNumber(raw?.votesCast, 0),
    eligibleVoterCount: readNumber(raw?.eligibleVoterCount, 0),
    turnSecondsTotal: readNumber(raw?.turnSecondsTotal, 0),
    turnDeadline: readNumber(raw?.turnDeadline, 0),
    turnStartsAt: readNumber(raw?.turnStartsAt, 0),
    serverTime: readNumber(raw?.serverTime, 0),
    graceDeadline: readNumber(raw?.graceDeadline, 0),
    lastReveal: extractReveal(raw?.lastReveal as Raw),
    result: extractResult(raw?.result as Raw),
  };
}
