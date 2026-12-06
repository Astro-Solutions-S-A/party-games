import { describe, expect, it } from "vitest";
import {
  QuorumTracker,
  countConnectedQuorum,
  majorityThreshold,
} from "../../src/games/shared/QuorumTracker.js";

describe("QuorumTracker", () => {
  it("computes strict majority (> 50%) thresholds for edge and normal counts", () => {
    expect(majorityThreshold(0)).toBe(0);
    expect(majorityThreshold(-3)).toBe(0);
    expect(majorityThreshold(1)).toBe(1);
    expect(majorityThreshold(2)).toBe(2);
    expect(majorityThreshold(3)).toBe(2);
    expect(majorityThreshold(4)).toBe(3);
    expect(majorityThreshold(5)).toBe(3);
  });

  it("counts only currently connected eligible players toward quorum", () => {
    const quorum = new QuorumTracker();
    quorum.set("p1", true);
    quorum.set("p2", true);

    // 4 connected -> need 3, not reached
    expect(quorum.evaluate(["p1", "p2", "p3", "p4"])).toEqual({
      count: 2,
      needed: 3,
      reached: false,
      activeSupporters: ["p1", "p2"],
    });

    // p4 disconnects -> 3 connected, need 2 -> reached!
    expect(quorum.evaluate(["p1", "p2", "p3"])).toEqual({
      count: 2,
      needed: 2,
      reached: true,
      activeSupporters: ["p1", "p2"],
    });

    // Disconnected supporter is ignored if absent from eligibleConnectedIds
    expect(quorum.evaluate(["p2", "p3", "p4"])).toEqual({
      count: 1,
      needed: 2,
      reached: false,
      activeSupporters: ["p2"],
    });
  });

  it("supports toggle, remove, clear, and handles empty eligible lists", () => {
    const quorum = new QuorumTracker();
    expect(quorum.toggle("p1")).toBe(true);
    expect(quorum.has("p1")).toBe(true);
    expect(quorum.toggle("p1")).toBe(false);
    expect(quorum.has("p1")).toBe(false);

    quorum.set("p1", true);
    quorum.set("p2", true);
    quorum.remove("p1");
    expect(quorum.has("p1")).toBe(false);
    expect(quorum.has("p2")).toBe(true);

    // Empty eligible list never reaches quorum
    expect(countConnectedQuorum([], new Set(["p2"]))).toEqual({
      count: 0,
      needed: 0,
      reached: false,
      activeSupporters: [],
    });

    quorum.clear();
    expect(quorum.evaluate(["p1", "p2"])).toEqual({
      count: 0,
      needed: 2,
      reached: false,
      activeSupporters: [],
    });
  });
});
