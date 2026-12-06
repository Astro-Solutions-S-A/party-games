import { useEffect, useState } from "react";

/** Above this skew the estimate is treated as "joined late" and the local clock is trusted. */
const MAX_TRUSTED_SKEW_MS = 5000;
const TICK_MS = 250;

export interface TurnClockInput {
  turnNumber: number;
  serverTime: number;
  turnDeadline: number;
  graceDeadline: number;
  turnStartsAt: number;
  turnSecondsTotal: number;
}

export interface TurnClocks {
  /** Estimated server epoch ms "now". */
  serverNow: number;
  /** Remaining ms of the current turn, or null when no turn is running. */
  turnMs: number | null;
  /** Remaining ms of the disconnection grace of the player in turn, or null. */
  graceMs: number | null;
  /** Ms until the next turn starts (result/reveal window), or null. */
  startsInMs: number | null;
}

/**
 * One ticking estimate of the server clock. The offset is measured once per turn
 * (local receive time minus the server's anchor) and shared by the turn timer,
 * the grace countdown and the 8 s result/reveal window.
 */
export function useTurnClocks(clock: TurnClockInput): TurnClocks {
  const { turnNumber, serverTime, turnDeadline, graceDeadline, turnStartsAt } = clock;
  const [serverNow, setServerNow] = useState(serverTime);

  useEffect(() => {
    const raw = Date.now() - serverTime;
    const offset = Math.abs(raw) <= MAX_TRUSTED_SKEW_MS ? raw : 0;
    const tick = () => setServerNow(Date.now() - offset);
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [turnNumber, serverTime]);

  const totalMs = clock.turnSecondsTotal * 1000;
  const clamp = (ms: number) => Math.max(0, Math.min(totalMs, ms));
  return {
    serverNow,
    turnMs: turnDeadline > 0 ? clamp(turnDeadline - serverNow) : null,
    graceMs: graceDeadline > 0 ? clamp(graceDeadline - serverNow) : null,
    startsInMs: turnStartsAt > 0 ? Math.max(0, turnStartsAt - serverNow) : null,
  };
}
