import { ImpostorGame } from "./impostor/ImpostorGame.js";
import { NumeroGame } from "./numero/NumeroGame.js";
import { OndaGame } from "./onda/OndaGame.js";
import { VeintiunoGame } from "./veintiuno/VeintiunoGame.js";
import type { GameCatalogMetadata, GameModule } from "./types.js";

export const GAME_CATALOG: readonly GameCatalogMetadata[] = [
  {
    id: "impostor",
    name: "Impostor",
    description:
      "Descubre quién no conoce el secreto dando pistas por turnos y votando antes de que el impostor gane.",
    enabled: true,
    badge: "",
    minPlayers: 3,
  },
  {
    id: "el-numero",
    name: "El número",
    description:
      "Todos ven el número de los demás menos el propio: pregunta por turnos y adivina el tuyo.",
    enabled: true,
    badge: "",
    minPlayers: 3,
  },
  {
    id: "la-onda",
    name: "La Onda",
    description: "Adivina en qué punto del espectro está la pista.",
    enabled: true,
    badge: "",
    minPlayers: 3,
  },
  {
    id: "veintiuno",
    name: "21 Mentiroso",
    description: "Pide cartas a tu ritmo y adivina quién se pasó de 21 sin decirlo.",
    enabled: true,
    badge: "",
    minPlayers: 3,
  },
] as const;

export function getGameCatalogEntry(gameId: string): GameCatalogMetadata | undefined {
  return GAME_CATALOG.find((game) => game.id === gameId);
}

export function createGameModule(gameId: string): GameModule {
  switch (gameId) {
    case "impostor":
      return new ImpostorGame();
    case "el-numero":
      return new NumeroGame();
    case "la-onda":
      return new OndaGame();
    case "veintiuno":
      return new VeintiunoGame();
    default:
      throw new Error(`Juego no disponible: ${gameId}`);
  }
}
