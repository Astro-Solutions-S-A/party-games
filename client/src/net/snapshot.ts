import type {
  GameCatalogSnapshot,
  ImpostorConfigSnapshot,
  ImpostorResultEntrySnapshot,
  ImpostorResultSnapshot,
  ImpostorSnapshot,
  ImpostorSubPhase,
  ImpostorWinner,
  PartyRoomSnapshot,
  PlayerSnapshot,
  PresetCategorySnapshot,
  PresetMode,
  RoomPhase,
  VoteOutcomeSnapshot,
  VoteOutcomeType,
  VoteTallySnapshot,
} from "./types.ts";
import { extractNumero } from "./snapshotNumero.ts";
import { extractOnda } from "./snapshotOnda.ts";
import { extractVeintiuno } from "./snapshotVeintiuno.ts";
import {
  readBoolean,
  readMapEntries,
  readNumber,
  readNumberMap,
  readObjectList,
  readString,
  readStringArray,
} from "./readers.ts";

const PHASES = ["lobby", "config", "round", "vote", "results"];

function isKnownPhase(raw: unknown): boolean {
  return typeof raw === "string" && PHASES.includes(raw);
}

function parsePhase(raw: unknown): RoomPhase {
  switch (raw) {
    case "lobby":
    case "config":
    case "round":
    case "vote":
    case "results":
      return raw;
    default:
      return "lobby";
  }
}

function parseSubPhase(raw: unknown): ImpostorSubPhase {
  switch (raw) {
    case "idle":
    case "submission":
    case "turns":
    case "voting":
    case "revote":
    case "impostor_guess":
    case "results":
      return raw;
    default:
      return "idle";
  }
}

function parsePresetMode(raw: unknown): PresetMode {
  return raw === "complement" ? "complement" : "fallback";
}

function parseVoteOutcomeType(raw: unknown): VoteOutcomeType {
  switch (raw) {
    case "ejected":
    case "tie_revote":
    case "tie_no_ejection":
      return raw;
    default:
      return "";
  }
}

function parseWinner(raw: unknown): ImpostorWinner {
  switch (raw) {
    case "crew":
    case "impostor":
    case "impostor_steal":
    case "cancelled":
      return raw;
    default:
      return "";
  }
}

function extractConfig(raw: Record<string, unknown> | undefined): ImpostorConfigSnapshot {
  return {
    presetCategoryId: readString(raw?.presetCategoryId, "lugares"),
    presetMode: parsePresetMode(raw?.presetMode),
    pointsNonImpostorWin: readNumber(raw?.pointsNonImpostorWin, 10),
    pointsImpostorWin: readNumber(raw?.pointsImpostorWin, 20),
    pointsImpostorSteal: readNumber(raw?.pointsImpostorSteal, 15),
    impostorWinRemainingCrew: readNumber(raw?.impostorWinRemainingCrew, 1),
  };
}

function extractVoteOutcome(
  raw: Record<string, unknown> | undefined,
): VoteOutcomeSnapshot {
  const tallies: VoteTallySnapshot[] = [];
  if (raw?.tallies && typeof (raw.tallies as Iterable<unknown>)[Symbol.iterator] === "function") {
    for (const item of raw.tallies as Iterable<Record<string, unknown>>) {
      tallies.push({
        targetSessionId: readString(item?.targetSessionId),
        targetName: readString(item?.targetName, "Jugador"),
        votes: readNumber(item?.votes, 0),
      });
    }
  }

  return {
    outcomeType: parseVoteOutcomeType(raw?.outcomeType),
    ejectedSessionId: readString(raw?.ejectedSessionId),
    ejectedName: readString(raw?.ejectedName),
    wasImpostor: readBoolean(raw?.wasImpostor, false),
    tiedPlayerIds: readStringArray(raw?.tiedPlayerIds),
    tallies,
  };
}

function extractResultEntries(raw: unknown): ImpostorResultEntrySnapshot[] {
  return readObjectList(raw).map((item) => ({
    sessionId: readString(item?.sessionId),
    name: readString(item?.name, "Jugador"),
    matchPoints: readNumber(item?.matchPoints, 0),
    totalPoints: readNumber(item?.totalPoints, 0),
    rank: readNumber(item?.rank, 0),
  }));
}

function extractResult(
  raw: Record<string, unknown> | undefined,
): ImpostorResultSnapshot {
  return {
    winner: parseWinner(raw?.winner),
    reason: readString(raw?.reason),
    impostorSessionId: readString(raw?.impostorSessionId),
    impostorName: readString(raw?.impostorName),
    secret: readString(raw?.secret),
    impostorGuess: readString(raw?.impostorGuess),
    impostorGuessCorrect: readBoolean(raw?.impostorGuessCorrect, false),
    awardedPoints: readNumberMap(raw?.awardedPoints),
    entries: extractResultEntries(raw?.entries),
  };
}

function extractImpostor(raw: Record<string, unknown> | undefined): ImpostorSnapshot {
  const categories: PresetCategorySnapshot[] = [];
  if (
    raw?.categories &&
    typeof (raw.categories as Iterable<unknown>)[Symbol.iterator] === "function"
  ) {
    for (const item of raw.categories as Iterable<Record<string, unknown>>) {
      categories.push({
        id: readString(item?.id),
        name: readString(item?.name),
        entryCount: readNumber(item?.entryCount, 0),
      });
    }
  }

  return {
    subPhase: parseSubPhase(raw?.subPhase),
    config: extractConfig(raw?.config as Record<string, unknown> | undefined),
    categories,
    roundPlayerIds: readStringArray(raw?.roundPlayerIds),
    ejectedPlayerIds: readStringArray(raw?.ejectedPlayerIds),
    submittedCounts: readNumberMap(raw?.submittedCounts),
    totalPoolEntries: readNumber(raw?.totalPoolEntries, 0),
    currentTurnSessionId: readString(raw?.currentTurnSessionId),
    turnNumber: readNumber(raw?.turnNumber, 0),
    voteRequestIds: readStringArray(raw?.voteRequestIds),
    voteRequestsNeeded: readNumber(raw?.voteRequestsNeeded, 0),
    voteRound: readNumber(raw?.voteRound, 0),
    voteCandidateIds: readStringArray(raw?.voteCandidateIds),
    votedPlayerIds: readStringArray(raw?.votedPlayerIds),
    lastVoteOutcome: extractVoteOutcome(
      raw?.lastVoteOutcome as Record<string, unknown> | undefined,
    ),
    result: extractResult(raw?.result as Record<string, unknown> | undefined),
  };
}

export function extractRoomSnapshot(rawState: unknown): PartyRoomSnapshot {
  const state = (rawState && typeof rawState === "object"
    ? rawState
    : {}) as Record<string, unknown>;

  const players: PlayerSnapshot[] = [];
  const playersById: Record<string, PlayerSnapshot> = {};

  for (const [key, rawPlayer] of readMapEntries<Record<string, unknown>>(
    state.players,
  )) {
    const sessionId = readString(rawPlayer?.sessionId, key);
    const snapshot: PlayerSnapshot = {
      sessionId,
      name: readString(rawPlayer?.name, "Jugador"),
      score: readNumber(rawPlayer?.score, 0),
      connected: readBoolean(rawPlayer?.connected, true),
      joinOrder: readNumber(rawPlayer?.joinOrder, 0),
    };
    players.push(snapshot);
    playersById[sessionId] = snapshot;
  }

  players.sort((a, b) => a.joinOrder - b.joinOrder);

  const games: GameCatalogSnapshot[] = [];
  if (
    state.games &&
    typeof (state.games as Iterable<unknown>)[Symbol.iterator] === "function"
  ) {
    for (const item of state.games as Iterable<Record<string, unknown>>) {
      games.push({
        id: readString(item?.id),
        name: readString(item?.name),
        description: readString(item?.description),
        enabled: readBoolean(item?.enabled, false),
        badge: readString(item?.badge),
        minPlayers: readNumber(item?.minPlayers, 3),
      });
    }
  }

  const roomCode = readString(state.roomCode);
  const selectedGameId = readString(state.selectedGameId);

  return {
    roomCode,
    phase: parsePhase(state.phase),
    hostSessionId: readString(state.hostSessionId),
    selectedGameId,
    synced:
      roomCode !== "" && selectedGameId !== "" && isKnownPhase(state.phase),
    roundNumber: readNumber(state.roundNumber, 0),
    players,
    playersById,
    games,
    impostor: extractImpostor(
      state.impostor as Record<string, unknown> | undefined,
    ),
    numero: extractNumero(state.numero as Record<string, unknown> | undefined),
    onda: extractOnda(state.onda as Record<string, unknown> | undefined),
    veintiuno: extractVeintiuno(
      state.veintiuno as Record<string, unknown> | undefined,
    ),
  };
}

/**
 * Returns a snapshot only when the room state has been fully decoded, so a
 * half-decoded state never reaches the UI (and never routes to a fallback).
 */
export function extractSyncedSnapshot(rawState: unknown): PartyRoomSnapshot | null {
  const snapshot = extractRoomSnapshot(rawState);
  return snapshot.synced ? snapshot : null;
}
