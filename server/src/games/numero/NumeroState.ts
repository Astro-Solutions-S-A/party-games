import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export type NumeroSubPhase = "idle" | "assignment" | "playing" | "results";

export class NumeroThemeInfo extends Schema {
  @type("string") id: string = "";
  @type("string") label: string = "";
  @type("number") suggestedMin: number = 1;
  @type("number") suggestedMax: number = 100;
  @type("number") suggestedStep: number = 1;
  /** True when the host cannot change range/step for this theme (all but "personalizado"). */
  @type("boolean") fixedRange: boolean = true;
}

export class NumeroConfig extends Schema {
  @type("string") themeId: string = "edad";
  /** Free-text label, only used when themeId === "personalizado". */
  @type("string") customLabel: string = "";
  @type("number") minNumber: number = 1;
  @type("number") maxNumber: number = 100;
  /** Valid values are minNumber + k * step. */
  @type("number") step: number = 1;
  @type("number") pointsCorrect: number = 10;
  @type("number") pointsWrong: number = 5;
  @type("number") turnSeconds: number = 60;
  @type("number") maxRounds: number = 5;
  /** "Última oportunidad": the lone remaining player gets one final turn, then the match ends. */
  @type("boolean") lastChance: boolean = true;
}

export class NumeroLastGuess extends Schema {
  /** Increments on every guess so clients can detect a new event. 0 = none yet. */
  @type("number") seq: number = 0;
  /** Server epoch ms of the guess. The client shows the result for 8 s (ADR-012). */
  @type("number") at: number = 0;
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("boolean") correct: boolean = false;
  /** The guessed value when wrong; -1 when correct (never echo the secret). */
  @type("number") value: number = -1;

  reset(): void {
    this.seq = 0;
    this.at = 0;
    this.sessionId = "";
    this.name = "";
    this.correct = false;
    this.value = -1;
  }
}

export class NumeroResultEntry extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("number") number: number = 0;
  @type("string") assignerSessionId: string = "";
  /** Empty-assigner fallback is "Servidor" (number was auto-generated). */
  @type("string") assignerName: string = "";
  @type("number") attempts: number = 0;
  @type("boolean") guessed: boolean = false;
  @type("number") score: number = 0;
  @type("number") matchPoints: number = 0;
  @type("number") rank: number = 0;
  /** Points breakdown (server-computed): base + bonus - penalty = matchPoints. */
  @type("number") basePoints: number = 0;
  @type("number") bonusPoints: number = 0;
  /** Always >= 0; the amount subtracted for wrong guesses. */
  @type("number") penaltyPoints: number = 0;
  /** 1-based round of the correct guess; 0 when the player never guessed. */
  @type("number") roundGuessed: number = 0;
}

export class NumeroState extends Schema {
  @type("string") subPhase: string = "idle";
  @type(NumeroConfig) config = new NumeroConfig();
  @type([NumeroThemeInfo]) themes = new ArraySchema<NumeroThemeInfo>();
  /** Effective theme label, shown on every screen during the match. */
  @type("string") themeLabel: string = "";
  /** Number of possible values: (max - min) / step + 1. */
  @type("number") possibleValues: number = 100;
  @type(["string"]) playerIds = new ArraySchema<string>();
  /** Assignment: players who already submitted the number they assign. */
  @type(["string"]) submittedIds = new ArraySchema<string>();
  @type("number") totalQuestions: number = 0;
  @type(["string"]) retiredIds = new ArraySchema<string>();
  @type({ map: "number" }) attempts = new MapSchema<number>();
  @type("string") currentTurnSessionId: string = "";
  @type("number") turnNumber: number = 0;
  @type("number") currentRound: number = 0;
  @type("number") turnSecondsTotal: number = 0;
  /** Server epoch ms when the current turn ends (0 when no turn). */
  @type("number") turnDeadline: number = 0;
  /**
   * Server epoch ms when the current holder's turn starts, only > 0 during the 8 s guess-result
   * window (the holder is already known but timer/deadline are not running). 0 otherwise.
   */
  @type("number") turnStartsAt: number = 0;
  /** Server epoch ms captured when the turn started; use it to correct clock skew. */
  @type("number") serverTime: number = 0;
  /** Server epoch ms until which the disconnected player in turn may return; 0 = no grace. */
  @type("number") graceDeadline: number = 0;
  /** True when the current turn is the "Última oportunidad" final turn of the lone remaining player. */
  @type("boolean") lastChanceTurn: boolean = false;
  /** True once the player in turn pressed "Ya pregunté". */
  @type("boolean") asked: boolean = false;
  @type(["string"]) nextConfirmedIds = new ArraySchema<string>();
  @type("number") nextNeeded: number = 0;
  @type(NumeroLastGuess) lastGuess = new NumeroLastGuess();
  @type("string") endReason: string = "";
  /** Populated ONLY in results. */
  @type([NumeroResultEntry]) results = new ArraySchema<NumeroResultEntry>();

  resetRound(): void {
    this.subPhase = "idle";
    this.playerIds.clear();
    this.submittedIds.clear();
    this.totalQuestions = 0;
    this.retiredIds.clear();
    this.attempts.clear();
    this.currentTurnSessionId = "";
    this.turnNumber = 0;
    this.currentRound = 0;
    this.turnSecondsTotal = 0;
    this.turnDeadline = 0;
    this.turnStartsAt = 0;
    this.serverTime = 0;
    this.graceDeadline = 0;
    this.lastChanceTurn = false;
    this.asked = false;
    this.nextConfirmedIds.clear();
    this.nextNeeded = 0;
    this.lastGuess.reset();
    this.endReason = "";
    this.results.clear();
  }
}
