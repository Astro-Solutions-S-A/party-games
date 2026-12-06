import { describe, expect, it } from "vitest";
import { TurnRotation, pickNextActiveTurn } from "../../src/games/shared/TurnRotation.js";

describe("TurnRotation", () => {
  it("rotates through eligible players and skips disconnected ones", () => {
    const rotation = new TurnRotation();
    const connected = new Set(["p1", "p2", "p3"]);

    const first = rotation.start(["p1", "p2", "p3"], (id) => connected.has(id));
    expect(first).toBe("p1");
    expect(rotation.getTurnNumber()).toBe(1);
    expect(rotation.isCurrent("p1")).toBe(true);

    // Disconnect p2 -> advancing from p1 skips directly to p3
    connected.delete("p2");
    expect(rotation.advance((id) => connected.has(id))).toBe("p3");
    expect(rotation.getTurnNumber()).toBe(2);

    // Wrapping around lands back on p1
    expect(rotation.advance((id) => connected.has(id))).toBe("p1");
    expect(rotation.getTurnNumber()).toBe(3);
  });

  it("supports deterministic shuffling when starting", () => {
    const rotation = new TurnRotation();
    rotation.start(["p1", "p2", "p3"], () => true, {
      shuffle: true,
      random: () => 0,
    });

    expect(rotation.getOrder()).toEqual(["p2", "p3", "p1"]);
    expect(rotation.getCurrent()).toBe("p2");
    expect(rotation.getTurnNumber()).toBe(1);
  });

  it("handles empty eligibility and lets a reconnecting player claim turn when empty", () => {
    const rotation = new TurnRotation();
    const connected = new Set(["p1", "p2"]);
    rotation.start(["p1", "p2"], (id) => connected.has(id));

    connected.clear();
    expect(rotation.advance((id) => connected.has(id))).toBe("");
    expect(rotation.getCurrent()).toBe("");
    expect(rotation.getTurnNumber()).toBe(1); // does not increment when nobody is eligible

    connected.add("p2");
    expect(rotation.claimIfEmpty("p1", (id) => connected.has(id))).toBe(false);
    expect(rotation.claimIfEmpty("p2", (id) => connected.has(id))).toBe(true);
    expect(rotation.getCurrent()).toBe("p2");
  });

  it("ensures current player is eligible and handles player removal", () => {
    const rotation = new TurnRotation();
    const active = new Set(["p1", "p2", "p3"]);
    rotation.start(["p1", "p2", "p3"], (id) => active.has(id));

    // Current player still eligible -> unchanged
    expect(rotation.ensureCurrentEligible((id) => active.has(id))).toBe("p1");
    expect(rotation.getTurnNumber()).toBe(1);

    // Current player becomes ineligible -> advances to p2
    active.delete("p1");
    expect(rotation.ensureCurrentEligible((id) => active.has(id))).toBe("p2");
    expect(rotation.getTurnNumber()).toBe(2);

    // Removing p2 and advancing moves to remaining active player p3
    rotation.removePlayer("p2");
    expect(rotation.getOrder()).toEqual(["p1", "p3"]);
    expect(rotation.advance((id) => active.has(id))).toBe("p3");

    rotation.reset();
    expect(rotation.getCurrent()).toBe("");
    expect(rotation.getTurnNumber()).toBe(0);
    expect(rotation.getOrder()).toEqual([]);
  });

  it("pickNextActiveTurn returns empty string for empty order", () => {
    expect(pickNextActiveTurn([], "", () => true)).toBe("");
  });
});
