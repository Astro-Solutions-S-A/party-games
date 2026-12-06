import { describe, expect, it } from "vitest";
import {
  countWords,
  parseEntryBatch,
  splitAndCleanEntries,
  validateSingleEntry,
} from "../../src/games/shared/entryParser.js";
import { normalizeText } from "../../src/games/shared/utils.js";

describe("entryParser", () => {
  it("splits on commas, semicolons, and line breaks, collapsing spaces and dropping empties", () => {
    expect(splitAndCleanEntries("Aeropuerto, puente, rio, casa")).toEqual([
      "Aeropuerto",
      "puente",
      "rio",
      "casa",
    ]);

    expect(
      splitAndCleanEntries("  Torre   Eiffel ;  \r\n  Río   Nilo\n\n ; , \r  Sol  "),
    ).toEqual(["Torre Eiffel", "Río Nilo", "Sol"]);

    expect(splitAndCleanEntries("  , ; \n \r\n  ")).toEqual([]);
  });

  it("counts words and validates max length and max word count", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("Torre Eiffel")).toBe(2);
    expect(countWords("uno dos tres cuatro")).toBe(4);

    expect(validateSingleEntry("a".repeat(40), 40, 4)).toEqual([]);
    expect(validateSingleEntry("a".repeat(41), 40, 4)).toEqual(["too_long"]);
    expect(validateSingleEntry("uno dos tres cuatro cinco", 40, 4)).toEqual([
      "too_many_words",
    ]);
    expect(
      validateSingleEntry("palabramuylarga dos tres cuatro cinco seis siete", 40, 4),
    ).toEqual(["too_long", "too_many_words"]);
  });

  it("classifies valid, invalid, duplicate (room and in-batch), and over-limit pieces", () => {
    const existing = new Set([normalizeText("Cafetería")]);
    const overForty = "SupercalifragilisticoespialidosoMuyLargoX";

    const result = parseEntryBatch(
      `cafeteria, Puente, puente, ${overForty}, uno dos tres cuatro cinco, Río, Casa`,
      {
        maxLength: 40,
        maxWords: 4,
        remainingCapacity: 2,
        existingNormalized: existing,
      },
    );

    expect(result.rawCount).toBe(7);
    expect(result.accepted).toEqual(["Puente", "Río"]);
    expect(result.duplicates).toEqual(["cafeteria", "puente"]);
    expect(result.invalid).toEqual([
      { text: overForty, reasons: ["too_long"] },
      { text: "uno dos tres cuatro cinco", reasons: ["too_many_words"] },
    ]);
    expect(result.overLimit).toEqual(["Casa"]);
  });

  it("handles zero remaining capacity without mutating caller's existing set", () => {
    const existing = new Set([normalizeText("Playa")]);
    const result = parseEntryBatch("Playa, Bosque, Montaña", {
      maxLength: 40,
      maxWords: 4,
      remainingCapacity: 0,
      existingNormalized: existing,
    });

    expect(result.accepted).toEqual([]);
    expect(result.duplicates).toEqual(["Playa"]);
    expect(result.overLimit).toEqual(["Bosque", "Montaña"]);
    expect(existing.size).toBe(1);
  });
});
