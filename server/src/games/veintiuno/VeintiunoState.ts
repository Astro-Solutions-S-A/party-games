import { ArraySchema, Schema, type } from "@colyseus/schema";
import {
  VEINTIUNO_DRAW_SECONDS,
  VEINTIUNO_ROUNDS,
  VEINTIUNO_VOTE_SECONDS,
} from "./constants.js";

export type VeintiunoSubPhase = "idle" | "config" | "drawing" | "voting" | "reveal" | "results";

export class VeintiunoConfig extends Schema {
  @type("number") rounds: number = VEINTIUNO_ROUNDS.default;
  @type("number") drawSeconds: number = VEINTIUNO_DRAW_SECONDS.default;
  @type("number") voteSeconds: number = VEINTIUNO_VOTE_SECONDS.default;
}

export class VeintiunoCard extends Schema {
  @type("string") rank: string = "";
  @type("string") suit: string = "";
}

/** Public view of one hand: face-up cards only. The hidden card never lives here. */
export class VeintiunoHand extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type([VeintiunoCard]) cards = new ArraySchema<VeintiunoCard>();
  @type("number") visibleSum: number = 0;
  @type("boolean") stood: boolean = false;
  @type("boolean") resolved: boolean = false;
}

export class VeintiunoRevealVote extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("boolean") saidOver: boolean = false;
  @type("boolean") correct: boolean = false;
  @type("number") points: number = 0;
}

export class VeintiunoRevealState extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("string") kind: string = "";
  @type("string") hiddenRank: string = "";
  @type("string") hiddenSuit: string = "";
  @type("number") total: number = 0;
  @type("boolean") isOver: boolean = false;
  @type("boolean") tableSaidOver: boolean = false;
  @type("number") handPoints: number = 0;
  @type([VeintiunoRevealVote]) votes = new ArraySchema<VeintiunoRevealVote>();

  reset(): void {
    this.sessionId = "";
    this.name = "";
    this.kind = "";
    this.hiddenRank = "";
    this.hiddenSuit = "";
    this.total = 0;
    this.isOver = false;
    this.tableSaidOver = false;
    this.handPoints = 0;
    this.votes.clear();
  }
}

export class VeintiunoResultEntry extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("number") totalPoints: number = 0;
  @type("number") matchPoints: number = 0;
  @type("number") rank: number = 0;
}

export class VeintiunoResultState extends Schema {
  @type("string") reason: string = "";
  @type([VeintiunoResultEntry]) entries = new ArraySchema<VeintiunoResultEntry>();

  reset(): void {
    this.reason = "";
    this.entries.clear();
  }
}

export class VeintiunoState extends Schema {
  @type("string") subPhase: string = "idle";
  @type(VeintiunoConfig) config = new VeintiunoConfig();
  @type("number") currentRound: number = 0;
  @type("number") totalRounds: number = 0;
  @type("number") turnNumber: number = 0;
  @type(["string"]) playerIds = new ArraySchema<string>();
  @type(["string"]) spectatorIds = new ArraySchema<string>();
  @type([VeintiunoHand]) hands = new ArraySchema<VeintiunoHand>();
  @type("string") judgedSessionId: string = "";
  @type("number") resolutionIndex: number = 0;
  @type("number") resolutionTotal: number = 0;
  /** Counts only: never who voted or what. */
  @type("number") votesCast: number = 0;
  @type("number") eligibleVoterCount: number = 0;
  @type("number") turnSecondsTotal: number = 0;
  @type("number") turnDeadline: number = 0;
  @type("number") turnStartsAt: number = 0;
  @type("number") serverTime: number = 0;
  @type("number") graceDeadline: number = 0;
  /** Populated ONLY during "reveal". */
  @type(VeintiunoRevealState) lastReveal = new VeintiunoRevealState();
  /** Populated ONLY during "results". */
  @type(VeintiunoResultState) result = new VeintiunoResultState();

  /** Clears the hand being judged: spotlight, counters and reveal. */
  resetResolution(): void {
    this.judgedSessionId = "";
    this.votesCast = 0;
    this.eligibleVoterCount = 0;
    this.lastReveal.reset();
  }

  resetRound(): void {
    this.subPhase = "idle";
    this.currentRound = 0;
    this.totalRounds = 0;
    this.turnNumber = 0;
    this.playerIds.clear();
    this.spectatorIds.clear();
    this.hands.clear();
    this.resolutionIndex = 0;
    this.resolutionTotal = 0;
    this.resetResolution();
    this.turnSecondsTotal = 0;
    this.turnDeadline = 0;
    this.turnStartsAt = 0;
    this.serverTime = 0;
    this.graceDeadline = 0;
    this.result.reset();
  }
}
