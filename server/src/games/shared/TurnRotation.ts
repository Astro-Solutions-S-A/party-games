import { shuffleArray } from "./utils.js";

/**
 * Reusable turn-order helper that skips disconnected or inactive players.
 */
export function pickNextActiveTurn(
  turnOrder: readonly string[],
  currentSessionId: string,
  isEligible: (sessionId: string) => boolean,
): string {
  if (turnOrder.length === 0) {
    return "";
  }
  const startIndex = turnOrder.indexOf(currentSessionId);
  const offsetStart = startIndex === -1 ? 0 : (startIndex + 1) % turnOrder.length;

  for (let i = 0; i < turnOrder.length; i++) {
    const candidate = turnOrder[(offsetStart + i) % turnOrder.length];
    if (isEligible(candidate)) {
      return candidate;
    }
  }

  return "";
}

export interface TurnRotationStartOptions {
  shuffle?: boolean;
  random?: () => number;
}

/**
 * Game-agnostic turn rotation manager that tracks player order, current turn holder,
 * and turn counter while skipping ineligible/disconnected players.
 */
export class TurnRotation {
  private order: string[] = [];
  private currentId: string = "";
  private turnNumber: number = 0;

  getOrder(): readonly string[] {
    return this.order;
  }

  getCurrent(): string {
    return this.currentId;
  }

  getTurnNumber(): number {
    return this.turnNumber;
  }

  isCurrent(playerId: string): boolean {
    return this.currentId !== "" && this.currentId === playerId;
  }

  reset(): void {
    this.order = [];
    this.currentId = "";
    this.turnNumber = 0;
  }

  start(
    playerIds: readonly string[],
    isEligible: (playerId: string) => boolean,
    options: TurnRotationStartOptions = {},
  ): string {
    this.order = options.shuffle
      ? shuffleArray(playerIds, options.random)
      : [...playerIds];
    this.currentId = pickNextActiveTurn(this.order, "", isEligible);
    this.turnNumber = this.order.length > 0 ? 1 : 0;
    return this.currentId;
  }

  advance(isEligible: (playerId: string) => boolean): string {
    const nextId = pickNextActiveTurn(this.order, this.currentId, isEligible);
    this.currentId = nextId;
    if (nextId !== "") {
      this.turnNumber += 1;
    }
    return nextId;
  }

  ensureCurrentEligible(isEligible: (playerId: string) => boolean): string {
    if (this.currentId === "" || !isEligible(this.currentId)) {
      return this.advance(isEligible);
    }
    return this.currentId;
  }

  claimIfEmpty(playerId: string, isEligible: (playerId: string) => boolean): boolean {
    if (this.currentId !== "" || !isEligible(playerId)) {
      return false;
    }
    this.currentId = playerId;
    return true;
  }

  removePlayer(playerId: string): void {
    const idx = this.order.indexOf(playerId);
    if (idx !== -1) {
      this.order.splice(idx, 1);
    }
  }
}
