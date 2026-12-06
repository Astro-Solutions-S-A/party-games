import { matchMaker } from "@colyseus/core";
import { describe, expect, it } from "vitest";
import {
  ROOM_CODE_LENGTH,
  RoomCodeRegistry,
  generateUniqueRoomCode,
  randomRoomCode,
} from "../src/rooms/roomCode.js";
import { PartyRoom } from "../src/rooms/PartyRoom.js";
import { TestPartyRoomHarness } from "./helpers.js";

describe("roomCode generation and uniqueness", () => {
  it("generates 4-letter uppercase room codes", () => {
    for (let i = 0; i < 50; i++) {
      const code = randomRoomCode();
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect(code).toMatch(/^[A-Z]{4}$/);
    }
  });

  it("retries on collision and never returns an already taken code", async () => {
    const taken = new Set(["AAAA", "BBBB"]);
    let callCount = 0;
    const sequence = [
      // First candidate -> AAAA (collision)
      0, 0, 0, 0,
      // Second candidate -> BBBB (collision)
      1 / 24, 1 / 24, 1 / 24, 1 / 24,
      // Third candidate -> CCCC (unique)
      2 / 24, 2 / 24, 2 / 24, 2 / 24,
    ];

    const code = await generateUniqueRoomCode(
      (candidate) => taken.has(candidate),
      {
        random: () => sequence[callCount++] ?? 0.5,
      },
    );

    expect(code).toBe("CCCC");
    expect(taken.has(code)).toBe(false);
  });

  it("generates 500 distinct codes with a RoomCodeRegistry", async () => {
    const registry = new RoomCodeRegistry();
    const generated = new Set<string>();

    for (let i = 0; i < 500; i++) {
      const code = await generateUniqueRoomCode((c) => registry.has(c));
      expect(registry.reserve(code)).toBe(true);
      expect(generated.has(code)).toBe(false);
      generated.add(code);
    }

    expect(generated.size).toBe(500);
    expect(registry.size).toBe(500);
  });

  it("assigns unique roomIds across concurrent PartyRooms and releases them on dispose", async () => {
    const registry = new RoomCodeRegistry();
    const rooms: TestPartyRoomHarness[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < 20; i++) {
      const harness = await TestPartyRoomHarness.create({ codeRegistry: registry });
      rooms.push(harness);
      expect(harness.room.roomId).toMatch(/^[A-Z]{4}$/);
      expect(harness.room.state.roomCode).toBe(harness.room.roomId);
      expect(seen.has(harness.room.roomId)).toBe(false);
      seen.add(harness.room.roomId);
    }

    expect(registry.size).toBe(20);
    const firstCode = rooms[0].room.roomId;
    rooms[0].dispose();
    expect(registry.has(firstCode)).toBe(false);
    expect(registry.size).toBe(19);

    for (let i = 1; i < rooms.length; i++) {
      rooms[i].dispose();
    }
    expect(registry.size).toBe(0);
  });

  it("integrates with Colyseus matchMaker without roomId collision", async () => {
    await matchMaker.setup();
    matchMaker.defineRoomType("party_test_unique", PartyRoom);
    try {
      const listings = await Promise.all([
        matchMaker.createRoom("party_test_unique", {}),
        matchMaker.createRoom("party_test_unique", {}),
        matchMaker.createRoom("party_test_unique", {}),
      ]);

      const ids = listings.map((l) => l.roomId);
      for (const id of ids) {
        expect(id).toMatch(/^[A-Z]{4}$/);
      }
      expect(new Set(ids).size).toBe(3);

      for (const id of ids) {
        await matchMaker.remoteRoomCall(id, "disconnect");
      }
    } finally {
      matchMaker.removeRoomType("party_test_unique");
    }
  });
});
