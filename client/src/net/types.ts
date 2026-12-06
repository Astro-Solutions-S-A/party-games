export type RoomPhase = "lobby" | "config" | "round" | "vote" | "results";

export type ImpostorSubPhase =
  | "idle"
  | "submission"
  | "turns"
  | "voting"
  | "revote"
  | "impostor_guess"
  | "results";

export type PresetMode = "fallback" | "complement";

export type VoteOutcomeType =
  | ""
  | "ejected"
  | "tie_revote"
  | "tie_no_ejection";

export type ImpostorWinner =
  | ""
  | "crew"
  | "impostor"
  | "impostor_steal"
  | "cancelled";

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "reconnecting"
  | "connected";

export interface PlayerSnapshot {
  sessionId: string;
  name: string;
  score: number;
  connected: boolean;
  joinOrder: number;
}

export interface GameCatalogSnapshot {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  badge: string;
  minPlayers: number;
}

export interface PresetCategorySnapshot {
  id: string;
  name: string;
  entryCount: number;
}

export interface ImpostorConfigSnapshot {
  presetCategoryId: string;
  presetMode: PresetMode;
  pointsNonImpostorWin: number;
  pointsImpostorWin: number;
  pointsImpostorSteal: number;
  impostorWinRemainingCrew: number;
}

export interface VoteTallySnapshot {
  targetSessionId: string;
  targetName: string;
  votes: number;
}

export interface VoteOutcomeSnapshot {
  outcomeType: VoteOutcomeType;
  ejectedSessionId: string;
  ejectedName: string;
  wasImpostor: boolean;
  tiedPlayerIds: string[];
  tallies: VoteTallySnapshot[];
}

export interface ImpostorResultSnapshot {
  winner: ImpostorWinner;
  reason: string;
  impostorSessionId: string;
  impostorName: string;
  secret: string;
  impostorGuess: string;
  impostorGuessCorrect: boolean;
  awardedPoints: Record<string, number>;
}

export interface ImpostorSnapshot {
  subPhase: ImpostorSubPhase;
  config: ImpostorConfigSnapshot;
  categories: PresetCategorySnapshot[];
  roundPlayerIds: string[];
  ejectedPlayerIds: string[];
  submittedCounts: Record<string, number>;
  totalPoolEntries: number;
  currentTurnSessionId: string;
  turnNumber: number;
  voteRequestIds: string[];
  voteRequestsNeeded: number;
  voteRound: number;
  voteCandidateIds: string[];
  votedPlayerIds: string[];
  lastVoteOutcome: VoteOutcomeSnapshot;
  result: ImpostorResultSnapshot;
}

export interface PartyRoomSnapshot {
  roomCode: string;
  phase: RoomPhase;
  hostSessionId: string;
  selectedGameId: string;
  roundNumber: number;
  players: PlayerSnapshot[];
  playersById: Record<string, PlayerSnapshot>;
  games: GameCatalogSnapshot[];
  impostor: ImpostorSnapshot;
}

export interface ImpostorPrivateState {
  gameId: "impostor";
  roundNumber: number;
  role: "impostor" | "crew" | null;
  secret?: string;
  myEntries?: string[];
}

export interface ServerErrorPayload {
  code?: string;
  message?: string;
}

export interface SavedSession {
  reconnectionToken: string;
  roomCode: string;
  playerName: string;
  savedAt: number;
}
