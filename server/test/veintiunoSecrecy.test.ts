import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rank } from "../src/games/veintiuno/deck.js";
import { type Fixture, privateOf, setupMatch, standAll, stateOf } from "./veintiunoHelpers.js";

afterEach(() => {
  vi.useRealTimers();
});

/** Everything the server has made visible to anyone but p1. */
function seenByOthers(f: Fixture): string {
  return JSON.stringify({
    state: f.harness.room.state.toJSON(),
    messages: f.clients.slice(1).map((client) => client.sentMessages),
  });
}

/**
 * Runs the same match where p1 differs only in the hidden card: with a K they go over after
 * drawing, with a 2 they do not. Records what the others can see at each checkpoint.
 */
async function play(hidden: Rank) {
  const f = await setupMatch(4, [[hidden, "5", "3", "6", "4", "7", "3", "8", "9"]]);
  const [p1, p2, p3] = f.clients;
  const seen: Record<string, string> = {};

  f.harness.action(p1, "draw_card");
  if (privateOf(f, p1).isOver) {
    f.harness.action(p1, "draw_card");
  }
  const p1Private = privateOf(f, p1);
  seen.drawing = seenByOthers(f);

  f.harness.drop(p3);
  f.harness.reconnect(p3);
  f.clients.slice(1).forEach((c) => f.harness.send(c, "request_private_state"));
  seen.drawingAfterResync = seenByOthers(f);

  standAll(f);
  expect(stateOf(f).subPhase).toBe("voting");
  expect(stateOf(f).judgedSessionId).toBe("p1");
  f.harness.action(p2, "cast_vote", { vote: "over" });
  seen.voting = seenByOthers(f);

  f.harness.drop(p3);
  f.harness.reconnect(p3);
  f.clients.slice(1).forEach((c) => f.harness.send(c, "request_private_state"));
  seen.votingAfterResync = seenByOthers(f);

  vi.advanceTimersByTime(15_000);
  seen.reveal = seenByOthers(f);
  f.harness.dispose();
  return { seen, p1Private };
}

describe("21 Mentiroso secrecy", () => {
  it("keeps a secretly-over player indistinguishable from one still playing until the reveal", async () => {
    const over = await play("K");
    const fine = await play("2");
    expect(over.p1Private).toMatchObject({ isOver: true, total: 24 });
    expect(fine.p1Private).toMatchObject({ isOver: false, total: 16 });

    for (const checkpoint of ["drawing", "drawingAfterResync", "voting", "votingAfterResync"]) {
      expect(over.seen[checkpoint], checkpoint).toBe(fine.seen[checkpoint]);
    }
    expect(over.seen.reveal).not.toBe(fine.seen.reveal);
  });

  it("sends each player only their own secrets and syncs face-up cards only", async () => {
    const f = await setupMatch(3, [["K", "5", "Q", "6", "J", "7", "9"]]);
    const [p1, p2, p3] = f.clients;
    f.harness.action(p1, "draw_card");
    standAll(f);
    f.harness.action(p2, "cast_vote", { vote: "over" });
    const state = stateOf(f).toJSON();
    expect(state.hands.map((h: any) => h.cards.map((c: any) => c.rank))).toEqual([
      ["5", "9"],
      ["6"],
      ["7"],
    ]);
    expect(state.lastReveal.sessionId).toBe("");
    expect(JSON.stringify(state)).not.toMatch(/"over"|not_over|"K"|"Q"|"J"/);
    for (const [client, own] of [[p1, "K"], [p2, "Q"], [p3, "J"]] as const) {
      const privates = f.harness.getMessages(client, "private_state") as Array<Record<string, any>>;
      expect(new Set(privates.flatMap((m) => m.hiddenCard?.rank ?? []))).toEqual(new Set([own]));
      expect(client.sentMessages.every((m) => m.type === "private_state")).toBe(true);
    }
    expect(privateOf(f, p3).myVote).toBeNull();
    f.harness.dispose();
  });
});
