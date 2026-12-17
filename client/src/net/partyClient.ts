import { useSyncExternalStore } from "react";
import {
  getServerEndpoint,
  PartySessionStore,
  type PartyStoreSnapshot,
} from "./partyStore.ts";

export { getServerEndpoint, type PartyStoreSnapshot };

const partyStore = new PartySessionStore();

const partyActions = {
  createRoom: (name: string) => partyStore.createRoom(name),
  joinRoom: (code: string, name: string) => partyStore.joinRoom(code, name),
  leaveRoom: () => partyStore.leaveRoom(),
  selectGame: (gameId: string) => partyStore.selectGame(gameId),
  startGame: () => partyStore.startGame(),
  returnToLobby: () => partyStore.returnToLobby(),
  resetScores: () => partyStore.resetScores(),
  newRound: () => partyStore.newRound(),
  openConfig: () => partyStore.openConfig(),
  sendGameAction: (action: string, payload?: Record<string, unknown>) =>
    partyStore.sendGameAction(action, payload),
  clearError: () => partyStore.clearError(),
  clearInfo: () => partyStore.clearInfo(),
};

export interface UsePartyRoomResult extends PartyStoreSnapshot {
  createRoom: (name: string) => Promise<void>;
  joinRoom: (code: string, name: string) => Promise<void>;
  leaveRoom: () => Promise<void>;
  selectGame: (gameId: string) => void;
  startGame: () => void;
  returnToLobby: () => void;
  resetScores: () => void;
  newRound: () => void;
  openConfig: () => void;
  sendGameAction: (action: string, payload?: Record<string, unknown>) => void;
  clearError: () => void;
  clearInfo: () => void;
}

export function usePartyRoom(): UsePartyRoomResult {
  const snapshot = useSyncExternalStore(
    partyStore.subscribe,
    partyStore.getSnapshot,
    partyStore.getSnapshot,
  );

  return {
    ...snapshot,
    ...partyActions,
  };
}
