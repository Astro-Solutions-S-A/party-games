export const DEFAULT_GRACE_MS = 15_000;
export const DEFAULT_RESULT_WINDOW_MS = 8_000;

/**
 * Schema-compatible clock fields synchronized to clients (matches client useTurnClocks).
 */
export interface TurnClockFields {
  turnSecondsTotal: number;
  turnDeadline: number;
  turnStartsAt: number;
  serverTime: number;
  graceDeadline: number;
}

export interface StartTurnTimerOptions {
  durationSeconds: number;
  delayMs?: number;
  /** Guard checked when a delayed window finishes before arming the turn clock. */
  canArm?: () => boolean;
  /** Called right after the turn clock is armed (both immediately and after delay). */
  onArmed?: (wasDelayed: boolean) => void;
  /** Called when the turn deadline expires. */
  onTimeout: () => void;
}

export interface StartGraceOptions {
  graceMs?: number;
  onExpire: () => void;
}

export interface StartWindowOptions {
  windowMs: number;
  onEnd: () => void;
}

/**
 * Game-agnostic turn, result-window, and disconnect-grace timer manager.
 * All timeout handles are unref'd so Node/tests never hang on dangling timers.
 */
export class TurnTimer {
  private mainTimer: ReturnType<typeof setTimeout> | null = null;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Starts a turn clock immediately, or after an optional result-window delay (`delayMs`).
   * During the delay window, `turnStartsAt > 0` and `turnDeadline === 0`.
   */
  startTurn(clock: TurnClockFields, options: StartTurnTimerOptions): void {
    this.clear();
    const delayMs = Math.max(0, options.delayMs ?? 0);
    clock.turnSecondsTotal = options.durationSeconds;
    clock.graceDeadline = 0;

    if (delayMs > 0) {
      const now = Date.now();
      clock.serverTime = now;
      clock.turnDeadline = 0;
      clock.turnStartsAt = now + delayMs;
      const handle = setTimeout(() => {
        this.mainTimer = null;
        if (options.canArm && !options.canArm()) {
          return;
        }
        this.armClock(clock, options, true);
      }, delayMs);
      handle.unref?.();
      this.mainTimer = handle;
      return;
    }

    this.armClock(clock, options, false);
  }

  /**
   * Starts a standalone result/reveal window (`turnStartsAt = now + windowMs`, `turnDeadline = 0`).
   */
  startWindow(clock: TurnClockFields, options: StartWindowOptions): void {
    this.clear();
    const now = Date.now();
    const windowMs = Math.max(0, options.windowMs);
    clock.serverTime = now;
    clock.turnDeadline = 0;
    clock.graceDeadline = 0;
    clock.turnStartsAt = now + windowMs;

    const handle = setTimeout(() => {
      this.mainTimer = null;
      clock.turnStartsAt = 0;
      options.onEnd();
    }, windowMs);
    handle.unref?.();
    this.mainTimer = handle;
  }

  /**
   * Starts a disconnect grace timer (default 15 s).
   * Suppressed while a result window is active (`turnStartsAt > 0`) or grace is already active.
   * When a turn clock is running (`turnDeadline > 0`), grace is capped at `turnDeadline`.
   */
  startGrace(clock: TurnClockFields, options: StartGraceOptions): boolean {
    if (this.graceTimer !== null || clock.turnStartsAt > 0) {
      return false;
    }
    const now = Date.now();
    const graceMs = Math.max(0, options.graceMs ?? DEFAULT_GRACE_MS);
    const deadline =
      clock.turnDeadline > 0 ? Math.min(now + graceMs, clock.turnDeadline) : now + graceMs;
    if (clock.turnDeadline === 0) {
      clock.serverTime = now;
    }
    clock.graceDeadline = deadline;

    const handle = setTimeout(() => {
      this.graceTimer = null;
      clock.graceDeadline = 0;
      options.onExpire();
    }, Math.max(0, deadline - now));
    handle.unref?.();
    this.graceTimer = handle;
    return true;
  }

  /** Clears only the disconnect grace timer while leaving any running turn clock intact. */
  endGrace(clock?: Pick<TurnClockFields, "graceDeadline">): void {
    if (this.graceTimer !== null) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    if (clock) {
      clock.graceDeadline = 0;
    }
  }

  /** Clears both the turn/window timer and any active grace timer. */
  clear(clock?: Pick<TurnClockFields, "turnDeadline" | "turnStartsAt" | "graceDeadline">): void {
    this.endGrace(clock);
    if (this.mainTimer !== null) {
      clearTimeout(this.mainTimer);
      this.mainTimer = null;
    }
    if (clock) {
      clock.turnDeadline = 0;
      clock.turnStartsAt = 0;
    }
  }

  /** Remaining ms in the current result/reveal window, or 0 if none is active. */
  remainingWindowMs(clock: Pick<TurnClockFields, "turnStartsAt">): number {
    return clock.turnStartsAt > 0 ? Math.max(0, clock.turnStartsAt - Date.now()) : 0;
  }

  isGraceActive(): boolean {
    return this.graceTimer !== null;
  }

  isActive(): boolean {
    return this.mainTimer !== null || this.graceTimer !== null;
  }

  private armClock(
    clock: TurnClockFields,
    options: StartTurnTimerOptions,
    wasDelayed: boolean,
  ): void {
    const now = Date.now();
    const durationMs = Math.max(0, options.durationSeconds * 1000);
    clock.turnStartsAt = 0;
    clock.serverTime = now;
    clock.turnDeadline = now + durationMs;

    const handle = setTimeout(() => {
      this.mainTimer = null;
      options.onTimeout();
    }, durationMs);
    handle.unref?.();
    this.mainTimer = handle;
    options.onArmed?.(wasDelayed);
  }
}
