import { useEffect, useState } from "react";
import type { NumeroSnapshot } from "../../net/types.ts";

/** Above this skew the estimate is treated as "joined late" and the local clock is trusted. */
const MAX_TRUSTED_SKEW_MS = 5000;
const TICK_MS = 250;

type TurnClock = Pick<
  NumeroSnapshot,
  "turnNumber" | "serverTime" | "turnDeadline" | "turnSecondsTotal"
>;

/** Remaining milliseconds of the current turn, or null when no turn is running. */
export function useTurnRemaining(clock: TurnClock): number | null {
  const { turnNumber, serverTime, turnDeadline, turnSecondsTotal } = clock;
  const active = turnDeadline > 0;
  const totalMs = turnSecondsTotal * 1000;
  const [remaining, setRemaining] = useState(totalMs);

  useEffect(() => {
    if (turnDeadline <= 0) return;
    // Clock offset estimated once per turn: local receive time minus server turn start.
    const raw = Date.now() - serverTime;
    const offset = Math.abs(raw) <= MAX_TRUSTED_SKEW_MS ? raw : 0;
    const tick = () => {
      const left = turnDeadline - (Date.now() - offset);
      setRemaining(Math.max(0, Math.min(totalMs, left)));
    };
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [turnNumber, serverTime, turnDeadline, totalMs]);

  return active ? remaining : null;
}
