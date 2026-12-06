import { ArraySchema, Schema, type } from "@colyseus/schema";

export type OndaSubPhase = "idle" | "config" | "clue" | "guessing" | "reveal" | "results";

export class OndaConfig extends Schema {
  @type("number") rounds: number = 2;
  @type("number") turnSeconds: number = 90;
}

export class OndaRevealGuess extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  /** Guessed position 0..100, or -1 if unlocked. */
  @type("number") guess: number = -1;
  @type("boolean") locked: boolean = false;
  /** Distance from target, or -1 if unlocked. */
  @type("number") distance: number = -1;
  @type("number") points: number = 0;
}

export class OndaRevealState extends Schema {
  @type("string") spectrumLeft: string = "";
  @type("string") spectrumRight: string = "";
  /** Target 0..100 ONLY populated during "reveal"; -1 when hidden/reset. */
  @type("number") target: number = -1;
  @type("string") clueGiverSessionId: string = "";
  @type("string") clueGiverName: string = "";
  @type("number") clueGiverPoints: number = 0;
  @type([OndaRevealGuess]) guesses = new ArraySchema<OndaRevealGuess>();

  reset(): void {
    this.spectrumLeft = "";
    this.spectrumRight = "";
    this.target = -1;
    this.clueGiverSessionId = "";
    this.clueGiverName = "";
    this.clueGiverPoints = 0;
    this.guesses.clear();
  }
}

export class OndaResultEntry extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("number") totalPoints: number = 0;
  @type("number") matchPoints: number = 0;
  @type("number") rank: number = 0;
}

export class OndaBestGuess extends Schema {
  @type("boolean") hasBest: boolean = false;
  @type("string") playerSessionId: string = "";
  @type("string") playerName: string = "";
  @type("string") spectrumLeft: string = "";
  @type("string") spectrumRight: string = "";
  @type("number") target: number = -1;
  @type("number") guess: number = -1;
  @type("number") distance: number = -1;
  @type("number") points: number = 0;

  reset(): void {
    this.hasBest = false;
    this.playerSessionId = "";
    this.playerName = "";
    this.spectrumLeft = "";
    this.spectrumRight = "";
    this.target = -1;
    this.guess = -1;
    this.distance = -1;
    this.points = 0;
  }
}

export class OndaResultState extends Schema {
  @type("string") reason: string = "";
  @type([OndaResultEntry]) entries = new ArraySchema<OndaResultEntry>();
  @type(OndaBestGuess) bestGuess = new OndaBestGuess();

  reset(): void {
    this.reason = "";
    this.entries.clear();
    this.bestGuess.reset();
  }
}

export class OndaState extends Schema {
  @type("string") subPhase: string = "idle";
  @type(OndaConfig) config = new OndaConfig();
  @type("number") currentRound: number = 0;
  @type("number") totalRounds: number = 0;
  @type("number") turnNumber: number = 0;
  @type(["string"]) playerIds = new ArraySchema<string>();
  @type(["string"]) spectatorIds = new ArraySchema<string>();
  @type("string") clueGiverSessionId: string = "";
  @type("string") spectrumLeft: string = "";
  @type("string") spectrumRight: string = "";
  @type("boolean") redrawUsed: boolean = false;
  @type("number") turnSecondsTotal: number = 0;
  /** Server epoch ms when the active clue or guessing timer expires (0 during reveal/idle). */
  @type("number") turnDeadline: number = 0;
  /** Server epoch ms when the 8 s reveal window ends (0 otherwise). */
  @type("number") turnStartsAt: number = 0;
  /** Server epoch ms anchor for client clock-skew correction. */
  @type("number") serverTime: number = 0;
  /** Server epoch ms until which a disconnected clue-giver may return (0 = no grace). */
  @type("number") graceDeadline: number = 0;
  /** Session IDs of guessers who locked in this turn (NEVER positions!). */
  @type(["string"]) lockedGuesserIds = new ArraySchema<string>();
  /** Connected non-clue-giver participants eligible to lock this turn. */
  @type("number") eligibleGuesserCount: number = 0;
  /** Populated ONLY during "reveal" and reset before the next turn. */
  @type(OndaRevealState) lastReveal = new OndaRevealState();
  /** Populated ONLY during "results". */
  @type(OndaResultState) result = new OndaResultState();

  resetRound(): void {
    this.subPhase = "idle";
    this.currentRound = 0;
    this.totalRounds = 0;
    this.turnNumber = 0;
    this.playerIds.clear();
    this.spectatorIds.clear();
    this.clueGiverSessionId = "";
    this.spectrumLeft = "";
    this.spectrumRight = "";
    this.redrawUsed = false;
    this.turnSecondsTotal = 0;
    this.turnDeadline = 0;
    this.turnStartsAt = 0;
    this.serverTime = 0;
    this.graceDeadline = 0;
    this.lockedGuesserIds.clear();
    this.eligibleGuesserCount = 0;
    this.lastReveal.reset();
    this.result.reset();
  }
}
