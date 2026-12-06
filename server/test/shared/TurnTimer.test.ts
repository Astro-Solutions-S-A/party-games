import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GRACE_MS,
  DEFAULT_RESULT_WINDOW_MS,
  type TurnClockFields,
  TurnTimer,
} from "../../src/games/shared/TurnTimer.js";

function createClock(): TurnClockFields {
  return {
    turnSecondsTotal: 0,
    turnDeadline: 0,
    turnStartsAt: 0,
    serverTime: 0,
    graceDeadline: 0,
  };
}

describe("TurnTimer", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("arms an immediate turn clock and fires onTimeout at deadline", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000);
    const timer = new TurnTimer();
    const clock = createClock();
    const onArmed = vi.fn();
    const onTimeout = vi.fn();

    timer.startTurn(clock, { durationSeconds: 30, onArmed, onTimeout });

    expect(clock).toEqual({
      turnSecondsTotal: 30,
      turnDeadline: 31_000,
      turnStartsAt: 0,
      serverTime: 1_000,
      graceDeadline: 0,
    });
    expect(onArmed).toHaveBeenCalledWith(false);
    expect(timer.isActive()).toBe(true);

    vi.advanceTimersByTime(29_999);
    expect(onTimeout).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(timer.isActive()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("delays arming the turn clock during a result window and honors canArm", () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    const timer = new TurnTimer();
    const clock = createClock();
    const onArmed = vi.fn();
    const onTimeout = vi.fn();

    timer.startTurn(clock, {
      durationSeconds: 45,
      delayMs: DEFAULT_RESULT_WINDOW_MS,
      canArm: () => true,
      onArmed,
      onTimeout,
    });

    expect(clock.turnStartsAt).toBe(5_000 + DEFAULT_RESULT_WINDOW_MS);
    expect(clock.turnDeadline).toBe(0);
    expect(timer.remainingWindowMs(clock)).toBe(DEFAULT_RESULT_WINDOW_MS);
    expect(onArmed).not.toHaveBeenCalled();

    vi.advanceTimersByTime(3_000);
    expect(timer.remainingWindowMs(clock)).toBe(5_000);

    vi.advanceTimersByTime(5_000);
    expect(clock.turnStartsAt).toBe(0);
    expect(clock.turnDeadline).toBe(5_000 + DEFAULT_RESULT_WINDOW_MS + 45_000);
    expect(onArmed).toHaveBeenCalledWith(true);

    vi.advanceTimersByTime(45_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aborts delayed turn arming when canArm returns false", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const timer = new TurnTimer();
    const clock = createClock();
    const onArmed = vi.fn();
    const onTimeout = vi.fn();

    timer.startTurn(clock, {
      durationSeconds: 30,
      delayMs: 8_000,
      canArm: () => false,
      onArmed,
      onTimeout,
    });

    vi.advanceTimersByTime(8_000);
    expect(onArmed).not.toHaveBeenCalled();
    expect(onTimeout).not.toHaveBeenCalled();
    expect(clock.turnDeadline).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("suppresses grace during a result window, caps grace at turnDeadline, and endGrace preserves turn clock", () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const timer = new TurnTimer();
    const clock = createClock();
    const onTimeout = vi.fn();
    const onExpire = vi.fn();

    timer.startTurn(clock, { durationSeconds: 20, delayMs: 8_000, onTimeout });
    expect(timer.startGrace(clock, { onExpire })).toBe(false);
    expect(clock.graceDeadline).toBe(0);

    vi.advanceTimersByTime(8_000);
    // 20 s left -> grace is 15 s
    expect(timer.startGrace(clock, { onExpire })).toBe(true);
    expect(clock.graceDeadline).toBe(8_000 + DEFAULT_GRACE_MS);
    expect(timer.isGraceActive()).toBe(true);
    // Duplicate startGrace is ignored
    expect(timer.startGrace(clock, { onExpire })).toBe(false);

    vi.advanceTimersByTime(10_000);
    timer.endGrace(clock);
    expect(clock.graceDeadline).toBe(0);
    expect(timer.isGraceActive()).toBe(false);
    expect(onExpire).not.toHaveBeenCalled();

    // 10 s left on turn -> grace is capped at turnDeadline (28_000)
    expect(timer.startGrace(clock, { onExpire })).toBe(true);
    expect(clock.graceDeadline).toBe(28_000);

    vi.advanceTimersByTime(10_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("supports standalone grace (no turn clock) and standalone reveal windows with clean clear()", () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const timer = new TurnTimer();
    const clock = createClock();
    clock.turnSecondsTotal = 90;

    const onGraceExpire = vi.fn();
    expect(timer.startGrace(clock, { onExpire: onGraceExpire })).toBe(true);
    expect(clock.graceDeadline).toBe(10_000 + DEFAULT_GRACE_MS);
    expect(clock.serverTime).toBe(10_000);

    vi.advanceTimersByTime(DEFAULT_GRACE_MS);
    expect(onGraceExpire).toHaveBeenCalledTimes(1);
    expect(clock.graceDeadline).toBe(0);

    const onWindowEnd = vi.fn();
    timer.startWindow(clock, { windowMs: DEFAULT_RESULT_WINDOW_MS, onEnd: onWindowEnd });
    expect(clock.turnStartsAt).toBe(25_000 + DEFAULT_RESULT_WINDOW_MS);
    expect(clock.turnDeadline).toBe(0);
    expect(timer.remainingWindowMs(clock)).toBe(DEFAULT_RESULT_WINDOW_MS);

    timer.clear(clock);
    expect(clock.turnStartsAt).toBe(0);
    expect(clock.turnDeadline).toBe(0);
    expect(clock.graceDeadline).toBe(0);
    expect(timer.isActive()).toBe(false);

    vi.advanceTimersByTime(20_000);
    expect(onWindowEnd).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
