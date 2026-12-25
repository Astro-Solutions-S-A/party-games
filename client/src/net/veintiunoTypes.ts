export type VeintiunoSubPhase =
  | "idle"
  | "config"
  | "drawing"
  | "voting"
  | "reveal"
  | "results";

export type VeintiunoRank =
  | "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

export type VeintiunoSuit = "spades" | "hearts" | "diamonds" | "clubs";

export type VeintiunoEndReason = "" | "rounds_completed" | "not_enough_players";

export type VeintiunoRevealKind = "public_over" | "safe" | "voted";

export type VeintiunoVote = "over" | "not_over";

export interface VeintiunoCardSnapshot {
  rank: VeintiunoRank;
  suit: VeintiunoSuit;
}

export interface VeintiunoConfigSnapshot {
  rounds: number;
  drawSeconds: number;
  voteSeconds: number;
}

export interface VeintiunoHandSnapshot {
  sessionId: string;
  name: string;
  /** Face-up cards only. */
  cards: VeintiunoCardSnapshot[];
  /** Sum of the face-up cards, aces counted as 1. */
  visibleSum: number;
  stood: boolean;
  resolved: boolean;
}

export interface VeintiunoRevealVoteSnapshot {
  sessionId: string;
  name: string;
  saidOver: boolean;
  correct: boolean;
  points: number;
}

export interface VeintiunoRevealSnapshot {
  /** "" when there is no reveal. */
  sessionId: string;
  name: string;
  kind: VeintiunoRevealKind;
  hiddenCard: VeintiunoCardSnapshot | null;
  total: number;
  isOver: boolean;
  tableSaidOver: boolean;
  handPoints: number;
  votes: VeintiunoRevealVoteSnapshot[];
}

export interface VeintiunoResultEntrySnapshot {
  sessionId: string;
  name: string;
  totalPoints: number;
  matchPoints: number;
  rank: number;
}

export interface VeintiunoResultSnapshot {
  reason: VeintiunoEndReason;
  entries: VeintiunoResultEntrySnapshot[];
}

export interface VeintiunoStateSnapshot {
  subPhase: VeintiunoSubPhase;
  config: VeintiunoConfigSnapshot;
  currentRound: number;
  totalRounds: number;
  turnNumber: number;
  playerIds: string[];
  spectatorIds: string[];
  hands: VeintiunoHandSnapshot[];
  judgedSessionId: string;
  /** 1-based position of the judged hand in the resolution order. */
  resolutionIndex: number;
  resolutionTotal: number;
  votesCast: number;
  eligibleVoterCount: number;
  turnSecondsTotal: number;
  turnDeadline: number;
  turnStartsAt: number;
  serverTime: number;
  graceDeadline: number;
  lastReveal: VeintiunoRevealSnapshot;
  result: VeintiunoResultSnapshot;
}

export interface VeintiunoPrivateState {
  gameId: "veintiuno";
  subPhase: VeintiunoSubPhase;
  spectator: boolean;
  hiddenCard: VeintiunoCardSnapshot | null;
  /** Best real total (ace 1 or 11). */
  total: number | null;
  isOver: boolean;
  myVote: VeintiunoVote | null;
}
