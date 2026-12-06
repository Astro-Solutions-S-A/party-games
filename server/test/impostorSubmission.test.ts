import { describe, expect, it } from "vitest";
import {
  type ImpostorPrivateState,
  MAX_ENTRIES_PER_PLAYER,
  MAX_ENTRY_LENGTH,
  MAX_ENTRY_WORDS,
} from "../src/games/impostor/ImpostorGame.js";
import { findImpostorAndCrew, setupImpostorRound } from "./impostorHelpers.js";

const THREE_PLAYERS = ["Ana", "Bruno", "Carla"] as const;

describe("Impostor submission normalization, validation, and removal", () => {
  it("exports updated entry length, word, and per-player limits", () => {
    expect(MAX_ENTRIES_PER_PLAYER).toBe(5);
    expect(MAX_ENTRY_LENGTH).toBe(40);
    expect(MAX_ENTRY_WORDS).toBe(4);
  });

  it("splits commas, semicolons, and newlines into atomic entries and collapses whitespace", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5],
    });
    const [p1, p2] = clients;

    harness.action(p1, "submit_entry", { text: "Aeropuerto, puente, rio, casa" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(4);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(4);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Aeropuerto", "puente", "rio", "casa"]);
    expect(harness.getLastMessage(p1, "error")).toBeUndefined();

    harness.action(p2, "submit_entry", {
      text: "  Torre   Eiffel  ;  Bosque   oscuro\n  Playa\r\n  Museo  ",
    });
    expect(harness.room.state.impostor.submittedCounts.get("p2")).toBe(4);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(8);
    expect(
      (harness.getLastMessage(p2, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Torre Eiffel", "Bosque oscuro", "Playa", "Museo"]);
    expect(harness.getLastMessage(p2, "error")).toBeUndefined();

    harness.dispose();
  });

  it("accepts valid pieces while reporting over-length and over-word-count pieces in Spanish", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5],
    });
    const [p1, p2] = clients;

    const tooLong = "EstacionEspacialInternacionalDeInvestigacion";
    const tooManyWords = "una casa grande con jardin";

    harness.action(p1, "submit_entry", {
      text: `Faro, ${tooLong}, ${tooManyWords}, Volcán`,
    });

    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(2);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(2);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Faro", "Volcán"]);

    const partialErr = harness.getLastMessage(p1, "error") as {
      code: string;
      message: string;
    };
    expect(partialErr.code).toBe("SUBMISSION_PARTIAL");
    expect(partialErr.message).toContain("2");
    expect(partialErr.message).toContain(tooLong);
    expect(partialErr.message).toContain("40 caracteres");
    expect(partialErr.message).toContain(tooManyWords);
    expect(partialErr.message).toContain("4 palabras");

    // All-invalid submission stores nothing and reports ENTRY_INVALID
    harness.action(p2, "submit_entry", { text: tooManyWords });
    expect(harness.room.state.impostor.submittedCounts.get("p2")).toBe(0);
    const invalidErr = harness.getLastMessage(p2, "error") as {
      code: string;
      message: string;
    };
    expect(invalidErr.code).toBe("ENTRY_INVALID");
    expect(invalidErr.message).toContain(tooManyWords);
    expect(invalidErr.message).toContain("4 palabras");

    harness.dispose();
  });

  it("enforces the per-player limit of 5 across multiple submissions with Spanish acceptance count", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5],
    });
    const [p1] = clients;

    harness.action(p1, "submit_entry", { text: "Uno, Dos, Tres" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(3);

    harness.action(p1, "submit_entry", { text: "Cuatro, Cinco, Seis, Siete" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(5);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(5);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Uno", "Dos", "Tres", "Cuatro", "Cinco"]);

    const partialErr = harness.getLastMessage(p1, "error") as {
      code: string;
      message: string;
    };
    expect(partialErr.code).toBe("SUBMISSION_PARTIAL");
    expect(partialErr.message).toContain("2");
    expect(partialErr.message).toContain("Seis");
    expect(partialErr.message).toContain("Siete");

    // Subsequent submission when already at 5/5 reports ENTRY_LIMIT_REACHED
    harness.action(p1, "submit_entry", { text: "Ocho" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(5);
    const limitErr = harness.getLastMessage(p1, "error") as {
      code: string;
      message: string;
    };
    expect(limitErr.code).toBe("ENTRY_LIMIT_REACHED");
    expect(limitErr.message).toContain("0");
    expect(limitErr.message).toContain("5");
    expect(limitErr.message).toContain("Ocho");

    harness.dispose();
  });

  it("ignores case- and accent-insensitive duplicates across the room and within a batch", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5],
    });
    const [p1, p2] = clients;

    // In-batch duplicate (case + accent insensitive)
    harness.action(p1, "submit_entry", { text: "Cafetería, cafeteria, Estación" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(2);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Cafetería", "Estación"]);
    const batchErr = harness.getLastMessage(p1, "error") as {
      code: string;
      message: string;
    };
    expect(batchErr.code).toBe("SUBMISSION_PARTIAL");
    expect(batchErr.message).toContain("cafeteria");
    expect(batchErr.message).toContain("pozo");

    // Cross-player duplicate only -> ENTRY_DUPLICATE, nothing stored
    harness.action(p2, "submit_entry", { text: "ESTACION" });
    expect(harness.room.state.impostor.submittedCounts.get("p2")).toBe(0);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(2);
    const dupErr = harness.getLastMessage(p2, "error") as {
      code: string;
      message: string;
    };
    expect(dupErr.code).toBe("ENTRY_DUPLICATE");
    expect(dupErr.message).toContain("ESTACION");
    expect(dupErr.message).toContain("pozo");

    // Cross-player duplicate mixed with valid entry -> valid stored, duplicate reported
    harness.action(p2, "submit_entry", { text: "cafetería, Biblioteca" });
    expect(harness.room.state.impostor.submittedCounts.get("p2")).toBe(1);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(3);
    expect(
      (harness.getLastMessage(p2, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Biblioteca"]);
    const mixedErr = harness.getLastMessage(p2, "error") as {
      code: string;
      message: string;
    };
    expect(mixedErr.code).toBe("SUBMISSION_PARTIAL");
    expect(mixedErr.message).toContain("cafetería");
    expect(mixedErr.message).toContain("pozo");

    harness.dispose();
  });

  it("allows removing own entries during submission and rejects unauthorized or out-of-phase removals", async () => {
    const { harness, clients } = await setupImpostorRound({
      names: THREE_PLAYERS,
      randomValues: [0.0, 0.0, 0.5],
    });
    const [p1, p2, p3] = clients;

    harness.action(p1, "submit_entry", { text: "Aeropuerto, Puente" });
    harness.action(p2, "submit_entry", { text: "Museo" });
    expect(harness.room.state.impostor.totalPoolEntries).toBe(3);

    // Removing another player's entry is rejected and does not alter state
    harness.action(p1, "remove_entry", { text: "Museo" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "ENTRY_NOT_FOUND",
    });
    expect(harness.room.state.impostor.submittedCounts.get("p2")).toBe(1);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(3);

    // Removing own entry updates counts, pool, and myEntries
    harness.action(p1, "remove_entry", { text: "Aeropuerto" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(1);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(2);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual(["Puente"]);

    // Removing last own entry sets count to 0 (Pendiente) so p3 submitting does not start turns
    harness.action(p1, "remove_entry", { text: "Puente" });
    expect(harness.room.state.impostor.submittedCounts.get("p1")).toBe(0);
    expect(harness.room.state.impostor.totalPoolEntries).toBe(1);
    expect(
      (harness.getLastMessage(p1, "private_state") as ImpostorPrivateState).myEntries,
    ).toEqual([]);

    // Removed entry can be submitted again; p3 submitting keeps submission open since p1 is 0
    harness.action(p3, "submit_entry", { text: "Aeropuerto" });
    expect(harness.room.state.impostor.subPhase).toBe("submission");

    // Once p1 submits again, turns start and remove_entry is rejected outside submission
    harness.action(p1, "submit_entry", { text: "Teatro" });
    expect(harness.room.state.impostor.subPhase).toBe("turns");

    harness.action(p1, "remove_entry", { text: "Teatro" });
    expect(harness.getLastMessage(p1, "error")).toMatchObject({
      code: "INVALID_PHASE",
    });

    harness.dispose();
  });

  it("never draws a comma-separated list as a single secret", async () => {
    const rawList = "Aeropuerto, puente, rio, casa";
    const expectedPieces = new Set(["Aeropuerto", "puente", "rio", "casa"]);

    for (let drawIdx = 0; drawIdx < 4; drawIdx++) {
      const { harness, clients } = await setupImpostorRound({
        names: THREE_PLAYERS,
        randomValues: [0.0, drawIdx / 4, 0.25, 0.5],
      });
      const [p1, p2, p3] = clients;

      // p1 is impostor (random 0.0); p2 submits comma-separated list; p3 submits single word
      harness.action(p1, "submit_entry", { text: "Teatro" });
      harness.action(p2, "submit_entry", { text: rawList });
      harness.action(p3, "submit_entry", { text: "Volcán" });

      expect(harness.room.state.impostor.subPhase).toBe("turns");
      expect(harness.room.state.impostor.totalPoolEntries).toBe(6);

      const { secret } = findImpostorAndCrew(harness, clients);
      expect(secret).not.toBe(rawList);
      expect(secret).not.toContain(",");
      expect(expectedPieces.has(secret) || secret === "Volcán").toBe(true);

      harness.dispose();
    }
  });
});
