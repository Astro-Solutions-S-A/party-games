import type {
  GameCatalogSnapshot,
  ImpostorConfigSnapshot,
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

interface MapLike<V> {
  forEach?: (cb: (value: V, key: string) => void) => void;
  entries?: () => IterableIterator<[string, V]>;
}

function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function readStringArray(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") {
    return [];
  }
  const iterable = raw as Iterable<unknown>;
  if (typeof (iterable as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function") {
    return Array.from(iterable, (item) => readString(item)).filter(
      (item) => item.length > 0,
    );
  }
  return [];
}

function readMapEntries<V>(raw: unknown): Array<[string, V]> {
  if (!raw || typeof raw !== "object") {
    return [];
  }
  const mapLike = raw as MapLike<V>;
  if (typeof mapLike.forEach === "function") {
    const out: Array<[string, V]> = [];
    mapLike.forEach((value, key) => {
      out.push([String(key), value]);
    });
    return out;
  }
  if (typeof mapLike.entries === "function") {
    return Array.from(mapLike.entries());
  }
  return Object.entries(raw as Record<string, V>);
}

function readNumberMap(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, value] of readMapEntries<unknown>(raw)) {
    result[key] = readNumber(value, 0);
  }
  return result;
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

  return {
    roomCode: readString(state.roomCode),
    phase: parsePhase(state.phase),
    hostSessionId: readString(state.hostSessionId),
    selectedGameId: readString(state.selectedGameId, "impostor"),
    roundNumber: readNumber(state.roundNumber, 0),
    players,
    playersById,
    games,
    impostor: extractImpostor(
      state.impostor as Record<string, unknown> | undefined,
    ),
  };
}
