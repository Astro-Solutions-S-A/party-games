import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";
import { NumeroState } from "../games/numero/NumeroState.js";
import { ImpostorState } from "../games/impostor/ImpostorState.js";
import { OndaState } from "../games/onda/OndaState.js";
import { VeintiunoState } from "../games/veintiuno/VeintiunoState.js";

export type RoomPhase = "lobby" | "config" | "round" | "vote" | "results";

export class PlayerState extends Schema {
  @type("string") sessionId: string = "";
  @type("string") name: string = "";
  @type("number") score: number = 0;
  @type("boolean") connected: boolean = true;
  @type("number") joinOrder: number = 0;
}

export class GameCatalogItem extends Schema {
  @type("string") id: string = "";
  @type("string") name: string = "";
  @type("string") description: string = "";
  @type("boolean") enabled: boolean = false;
  @type("string") badge: string = "";
  @type("number") minPlayers: number = 3;
}

export class PartyRoomState extends Schema {
  @type("string") roomCode: string = "";
  @type("string") phase: string = "lobby";
  @type("string") hostSessionId: string = "";
  @type("string") selectedGameId: string = "impostor";
  @type("number") roundNumber: number = 0;
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type([GameCatalogItem]) games = new ArraySchema<GameCatalogItem>();
  @type(ImpostorState) impostor = new ImpostorState();
  @type(NumeroState) numero = new NumeroState();
  @type(OndaState) onda = new OndaState();
  @type(VeintiunoState) veintiuno = new VeintiunoState();
}
