import { afterEach, describe, expect, it, vi } from "vitest";
import type { FakeClient } from "./helpers.js";
import {
  type Fixture,
  draw,
  drawRequest,
  errorCode,
  finishResolution,
  handOf,
  privateOf,
  setupMatch,
  standAll,
  stateOf,
} from "./veintiunoHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("21 Mentiroso repeated and late draw requests", () => {
  const cardsOf = (f: Fixture, client: FakeClient) => handOf(f, client).cards.length;
  const sendDraw = (f: Fixture, client: FakeClient, payload?: Record<string, unknown>) =>
    f.harness.action(client, "draw_card", payload);
  const request = (f: Fixture, client: FakeClient, cardCount: number) => ({
    ...drawRequest(f, client),
    cardCount,
  });
  /** Synced state plus everything each client has ever received. */
  const everything = (f: Fixture) =>
    JSON.stringify([f.harness.room.state.toJSON(), f.clients.map((c) => c.sentMessages)]);

  it("adds one card for two requests with the same count, then one for the new count", async () => {
    const f = await setupMatch(3, [["2", "3", "4", "5", "6", "7", "2", "3"]]);
    const [p1, p2] = f.clients;
    const othersBefore = p2.sentMessages.length;
    sendDraw(f, p1, request(f, p1, 1));
    const afterFirst = everything(f);
    sendDraw(f, p1, request(f, p1, 1));
    expect(cardsOf(f, p1)).toBe(2);
    expect(everything(f)).toBe(afterFirst);
    sendDraw(f, p1, request(f, p1, 2));
    expect(cardsOf(f, p1)).toBe(3);
    expect(errorCode(f, p1)).toBeUndefined();
    expect(p2.sentMessages).toHaveLength(othersBefore);
    f.harness.dispose();
  });

  it("stays silent when the duplicate arrives after going over, standing or the phase ending", async () => {
    const f = await setupMatch(3, [["K", "Q", "5", "6", "2", "3", "5"]]);
    const [p1] = f.clients;
    sendDraw(f, p1, request(f, p1, 1));
    expect(privateOf(f, p1).isOver).toBe(true);
    let before = everything(f);
    sendDraw(f, p1, request(f, p1, 1));
    expect(everything(f)).toBe(before);

    f.harness.action(p1, "stand");
    before = everything(f);
    sendDraw(f, p1, request(f, p1, 1));
    expect(everything(f)).toBe(before);

    standAll(f, f.clients.slice(1));
    before = everything(f);
    sendDraw(f, p1, request(f, p1, 1));
    expect(everything(f)).toBe(before);
    f.harness.dispose();
  });

  it("ignores a missing or malformed count without drawing or replying", async () => {
    const f = await setupMatch(3);
    const [p1] = f.clients;
    const before = everything(f);
    const good = request(f, p1, 1);
    for (const payload of [
      undefined,
      {},
      { cardCount: 1 },
      { ...good, cardCount: "1" },
      { ...good, cardCount: 0 },
      { ...good, cardCount: 2 },
      { ...good, roundNumber: undefined },
      { ...good, currentRound: "1" },
    ]) {
      sendDraw(f, p1, payload);
    }
    expect(everything(f)).toBe(before);
    f.harness.dispose();
  });

  it("ignores a request queued in an earlier round, then accepts a current one", async () => {
    const f = await setupMatch(3);
    const [p1] = f.clients;
    const queued = drawRequest(f, p1);
    standAll(f);
    finishResolution(f);
    expect(stateOf(f).currentRound).toBe(2);
    expect(cardsOf(f, p1)).toBe(queued.cardCount);

    const before = everything(f);
    sendDraw(f, p1, queued);
    expect(everything(f)).toBe(before);
    draw(f, p1);
    expect(cardsOf(f, p1)).toBe(2);
    f.harness.dispose();
  });

  it("ignores a request queued in an earlier match, in the next deal or back in config", async () => {
    const f = await setupMatch(3, [], { rounds: 1 });
    const [host] = f.clients;
    const queued = drawRequest(f, host);
    const expectIgnored = () => {
      const before = everything(f);
      sendDraw(f, host, queued);
      expect(everything(f)).toBe(before);
    };
    standAll(f);
    finishResolution(f);
    expect(stateOf(f).subPhase).toBe("results");

    f.harness.send(host, "new_round");
    expect([stateOf(f).subPhase, stateOf(f).currentRound]).toEqual(["drawing", 1]);
    expectIgnored();
    draw(f, host);
    expect(cardsOf(f, host)).toBe(2);

    standAll(f);
    finishResolution(f);
    f.harness.send(host, "open_config");
    expect(stateOf(f).subPhase).toBe("config");
    expectIgnored();
    f.harness.dispose();
  });
});
