import { ImpostorGame } from "./impostor/ImpostorGame.js";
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
    description: "Juego de pistas numéricas en equipo.",
    enabled: false,
    badge: "Próximamente",
    minPlayers: 3,
  },
  {
    id: "la-onda",
    name: "La Onda",
    description: "Adivina en qué punto del espectro está la pista.",
    enabled: false,
    badge: "Próximamente",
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
    default:
      throw new Error(`Juego no disponible: ${gameId}`);
  }
}
