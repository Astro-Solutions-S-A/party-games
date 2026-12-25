import type { OndaPrivateState, OndaStateSnapshot } from "./ondaTypes.ts";
import type {
  VeintiunoPrivateState,
  VeintiunoStateSnapshot,
} from "./veintiunoTypes.ts";

export type {
  OndaBestGuessSnapshot,
  OndaConfigSnapshot,
  OndaEndReason,
  OndaPrivateRole,
  OndaPrivateState,
  OndaResultEntrySnapshot,
  OndaResultSnapshot,
  OndaRevealGuessSnapshot,
  OndaRevealSnapshot,
  OndaStateSnapshot,
  OndaSubPhase,
} from "./ondaTypes.ts";
export type {
  VeintiunoCardSnapshot,
  VeintiunoConfigSnapshot,
  VeintiunoEndReason,
  VeintiunoHandSnapshot,
  VeintiunoPrivateState,
  VeintiunoRevealSnapshot,
  VeintiunoStateSnapshot,
  VeintiunoSubPhase,
  VeintiunoVote,
} from "./veintiunoTypes.ts";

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

export interface ImpostorResultEntrySnapshot {
  sessionId: string;
  name: string;
  matchPoints: number;
  totalPoints: number;
  rank: number;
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
  entries: ImpostorResultEntrySnapshot[];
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

export type NumeroSubPhase = "idle" | "assignment" | "playing" | "results";

export type NumeroEndReason =
  | ""
  | "all_guessed"
  | "max_rounds"
  | "not_enough_players"
  | "last_chance";

export interface NumeroConfigSnapshot {
  themeId: string;
  customLabel: string;
  minNumber: number;
  maxNumber: number;
  step: number;
  pointsCorrect: number;
  pointsWrong: number;
  turnSeconds: number;
  maxRounds: number;
  lastChance: boolean;
}

export interface NumeroThemeSnapshot {
  id: string;
  label: string;
  suggestedMin: number;
  suggestedMax: number;
  suggestedStep: number;
  fixedRange: boolean;
}

export interface NumeroLastGuessSnapshot {
  seq: number;
  sessionId: string;
  name: string;
  correct: boolean;
  value: number;
  /** Server epoch ms of the guess. */
  at: number;
}

export interface NumeroResultEntrySnapshot {
  sessionId: string;
  name: string;
  number: number;
  assignerSessionId: string;
  assignerName: string;
  attempts: number;
  guessed: boolean;
  score: number;
  matchPoints: number;
  rank: number;
  /** Server-computed breakdown: basePoints + bonusPoints - penaltyPoints = matchPoints. */
  basePoints: number;
  bonusPoints: number;
  penaltyPoints: number;
  /** 1-based round of the correct guess; 0 when the player never guessed. */
  roundGuessed: number;
}

export interface NumeroSnapshot {
  subPhase: NumeroSubPhase;
  config: NumeroConfigSnapshot;
  themes: NumeroThemeSnapshot[];
  themeLabel: string;
  possibleValues: number;
  playerIds: string[];
  submittedIds: string[];
  totalQuestions: number;
  retiredIds: string[];
  attempts: Record<string, number>;
  currentTurnSessionId: string;
  turnNumber: number;
  currentRound: number;
  turnSecondsTotal: number;
  turnDeadline: number;
  serverTime: number;
  /** Server epoch ms until which a disconnected player in turn may return; 0 = none. */
  graceDeadline: number;
  /** Server epoch ms when the next turn starts, > 0 only during the guess-result window. */
  turnStartsAt: number;
  /** True during the "Última oportunidad" final turn of the lone remaining player. */
  lastChanceTurn: boolean;
  asked: boolean;
  nextConfirmedIds: string[];
  nextNeeded: number;
  lastGuess: NumeroLastGuessSnapshot;
  endReason: NumeroEndReason;
  results: NumeroResultEntrySnapshot[];
}

export interface PartyRoomSnapshot {
  roomCode: string;
  phase: RoomPhase;
  hostSessionId: string;
  /** Empty until the server's value has been decoded; never defaulted client-side. */
  selectedGameId: string;
  /** True once roomCode, phase and selectedGameId have all been decoded. */
  synced: boolean;
  roundNumber: number;
  players: PlayerSnapshot[];
  playersById: Record<string, PlayerSnapshot>;
  games: GameCatalogSnapshot[];
  impostor: ImpostorSnapshot;
  numero: NumeroSnapshot;
  onda: OndaStateSnapshot;
  veintiuno: VeintiunoStateSnapshot;
}

export interface ImpostorPrivateState {
  gameId: "impostor";
  roundNumber: number;
  role: "impostor" | "crew" | null;
  secret?: string;
  myEntries?: string[];
}

export interface NumeroNumberEntry {
  sessionId: string;
  name: string;
  number: number;
}

export interface NumeroPrivateState {
  gameId: "el-numero";
  subPhase: NumeroSubPhase;
  targetSessionId?: string;
  targetName?: string;
  spectator?: boolean;
  submitted?: boolean;
  submittedNumber?: number | null;
  myQuestions?: string[];
  numbers?: NumeroNumberEntry[];
  retired?: boolean;
  isMyTurn?: boolean;
  suggestions?: string[];
}

export type GamePrivateState =
  | ImpostorPrivateState
  | NumeroPrivateState
  | OndaPrivateState
  | VeintiunoPrivateState;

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
