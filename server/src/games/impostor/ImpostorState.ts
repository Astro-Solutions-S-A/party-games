import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export type ImpostorSubPhase =
  | "idle"
  | "submission"
  | "turns"
  | "voting"
  | "revote"
  | "impostor_guess"
  | "results";

export type PresetMode = "fallback" | "complement";

export type VoteOutcomeType = "" | "ejected" | "tie_revote" | "tie_no_ejection";

export type ImpostorWinner = "" | "crew" | "impostor" | "impostor_steal" | "cancelled";

export class PresetCategoryInfo extends Schema {
  @type("string") id: string = "";
  @type("string") name: string = "";
  @type("number") entryCount: number = 0;
}

export class ImpostorConfig extends Schema {
  @type("string") presetCategoryId: string = "lugares";
  @type("string") presetMode: string = "fallback";
  @type("number") pointsNonImpostorWin: number = 10;
  @type("number") pointsImpostorWin: number = 20;
  @type("number") pointsImpostorSteal: number = 15;
  @type("number") impostorWinRemainingCrew: number = 1;
}

export class VoteTallyEntry extends Schema {
  @type("string") targetSessionId: string = "";
  @type("string") targetName: string = "";
  @type("number") votes: number = 0;
}

export class VoteOutcome extends Schema {
  @type("string") outcomeType: string = "";
  @type("string") ejectedSessionId: string = "";
  @type("string") ejectedName: string = "";
  @type("boolean") wasImpostor: boolean = false;
  @type(["string"]) tiedPlayerIds = new ArraySchema<string>();
  @type([VoteTallyEntry]) tallies = new ArraySchema<VoteTallyEntry>();

  reset(): void {
    this.outcomeType = "";
    this.ejectedSessionId = "";
    this.ejectedName = "";
    this.wasImpostor = false;
    this.tiedPlayerIds.clear();
    this.tallies.clear();
  }
}

export class ImpostorResultEntry extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("number") matchPoints: number = 0;
  @type("number") totalPoints: number = 0;
  @type("number") rank: number = 0;
}

export class ImpostorResult extends Schema {
  @type("string") winner: string = "";
  @type("string") reason: string = "";
  @type("string") impostorSessionId: string = "";
  @type("string") impostorName: string = "";
  /** Populated ONLY when room.phase === "results". Always empty during active play. */
  @type("string") secret: string = "";
  @type("string") impostorGuess: string = "";
  @type("boolean") impostorGuessCorrect: boolean = false;
  @type({ map: "number" }) awardedPoints = new MapSchema<number>();
  @type([ImpostorResultEntry]) entries = new ArraySchema<ImpostorResultEntry>();

  reset(): void {
    this.winner = "";
    this.reason = "";
    this.impostorSessionId = "";
    this.impostorName = "";
    this.secret = "";
    this.impostorGuess = "";
    this.impostorGuessCorrect = false;
    this.awardedPoints.clear();
    this.entries.clear();
  }
}

export class ImpostorState extends Schema {
  @type("string") subPhase: string = "idle";
  @type(ImpostorConfig) config = new ImpostorConfig();
  @type([PresetCategoryInfo]) categories = new ArraySchema<PresetCategoryInfo>();
  @type(["string"]) roundPlayerIds = new ArraySchema<string>();
  @type(["string"]) ejectedPlayerIds = new ArraySchema<string>();
  @type({ map: "number" }) submittedCounts = new MapSchema<number>();
  @type("number") totalPoolEntries: number = 0;
  @type("string") currentTurnSessionId: string = "";
  @type("number") turnNumber: number = 0;
  @type(["string"]) voteRequestIds = new ArraySchema<string>();
  @type("number") voteRequestsNeeded: number = 0;
  @type("number") voteRound: number = 0;
  @type(["string"]) voteCandidateIds = new ArraySchema<string>();
  @type(["string"]) votedPlayerIds = new ArraySchema<string>();
  @type(VoteOutcome) lastVoteOutcome = new VoteOutcome();
  @type(ImpostorResult) result = new ImpostorResult();

  resetRound(): void {
    this.subPhase = "idle";
    this.roundPlayerIds.clear();
    this.ejectedPlayerIds.clear();
    this.submittedCounts.clear();
    this.totalPoolEntries = 0;
    this.currentTurnSessionId = "";
    this.turnNumber = 0;
    this.voteRequestIds.clear();
    this.voteRequestsNeeded = 0;
    this.voteRound = 0;
    this.voteCandidateIds.clear();
    this.votedPlayerIds.clear();
    this.lastVoteOutcome.reset();
    this.result.reset();
  }
}
