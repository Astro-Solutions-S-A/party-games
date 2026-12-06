export type OndaSubPhase =
  | "idle"
  | "config"
  | "clue"
  | "guessing"
  | "reveal"
  | "results";

export type OndaEndReason = "" | "rounds_completed" | "not_enough_players";

export type OndaPrivateRole = "clue_giver" | "guesser" | "spectator" | "none";

export interface OndaConfigSnapshot {
  rounds: number;
  turnSeconds: number;
}

export interface OndaRevealGuessSnapshot {
  sessionId: string;
  name: string;
  /** Guessed position 0..100, or -1 if unlocked. */
  guess: number;
  locked: boolean;
  /** Distance from target, or -1 if unlocked. */
  distance: number;
  points: number;
}

export interface OndaRevealSnapshot {
  spectrumLeft: string;
  spectrumRight: string;
  /** Target 0..100 ONLY during "reveal"; -1 when hidden/reset. */
  target: number;
  clueGiverSessionId: string;
  clueGiverName: string;
  clueGiverPoints: number;
  guesses: OndaRevealGuessSnapshot[];
}

export interface OndaResultEntrySnapshot {
  sessionId: string;
  name: string;
  totalPoints: number;
  matchPoints: number;
  rank: number;
}

export interface OndaBestGuessSnapshot {
  hasBest: boolean;
  playerSessionId: string;
  playerName: string;
  spectrumLeft: string;
  spectrumRight: string;
  target: number;
  guess: number;
  distance: number;
  points: number;
}

export interface OndaResultSnapshot {
  reason: OndaEndReason;
  entries: OndaResultEntrySnapshot[];
  bestGuess: OndaBestGuessSnapshot;
}

export interface OndaStateSnapshot {
  subPhase: OndaSubPhase;
  config: OndaConfigSnapshot;
  currentRound: number;
  totalRounds: number;
  turnNumber: number;
  playerIds: string[];
  spectatorIds: string[];
  clueGiverSessionId: string;
  spectrumLeft: string;
  spectrumRight: string;
  redrawUsed: boolean;
  turnSecondsTotal: number;
  turnDeadline: number;
  turnStartsAt: number;
  serverTime: number;
  graceDeadline: number;
  lockedGuesserIds: string[];
  eligibleGuesserCount: number;
  lastReveal: OndaRevealSnapshot;
  result: OndaResultSnapshot;
}

export interface OndaPrivateState {
  gameId: "la-onda";
  subPhase: OndaSubPhase;
  spectator: boolean;
  role: OndaPrivateRole;
  target: number | null;
  myLockedGuess: number | null;
}
