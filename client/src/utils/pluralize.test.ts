import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatCount, pluralize } from "./pluralize.ts";

describe("pluralize", () => {
  it("uses singular for 1 and -1, and plural for 0, 2, 10", () => {
    assert.equal(pluralize(0, "intento", "intentos"), "intentos");
    assert.equal(pluralize(1, "intento", "intentos"), "intento");
    assert.equal(pluralize(-1, "intento", "intentos"), "intento");
    assert.equal(pluralize(2, "intento", "intentos"), "intentos");
    assert.equal(pluralize(10, "intento", "intentos"), "intentos");
  });

  it("handles common Spanish nouns used across the client", () => {
    assert.equal(pluralize(1, "punto", "puntos"), "punto");
    assert.equal(pluralize(0, "punto", "puntos"), "puntos");
    assert.equal(pluralize(1, "entrada", "entradas"), "entrada");
    assert.equal(pluralize(5, "entrada", "entradas"), "entradas");
    assert.equal(pluralize(1, "jugador", "jugadores"), "jugador");
    assert.equal(pluralize(3, "jugador", "jugadores"), "jugadores");
    assert.equal(pluralize(1, "ronda", "rondas"), "ronda");
    assert.equal(pluralize(2, "ronda", "rondas"), "rondas");
  });
});

describe("formatCount", () => {
  it("formats raw numbers with matching Spanish pluralization", () => {
    assert.equal(formatCount(0, "punto", "puntos"), "0 puntos");
    assert.equal(formatCount(1, "punto", "puntos"), "1 punto");
    assert.equal(formatCount(-1, "punto", "puntos"), "-1 punto");
    assert.equal(formatCount(2, "punto", "puntos"), "2 puntos");
    assert.equal(formatCount(10, "ronda", "rondas"), "10 rondas");
    assert.equal(formatCount(1, "intento", "intentos"), "1 intento");
    assert.equal(formatCount(1, "entrada", "entradas"), "1 entrada");
    assert.equal(formatCount(1, "jugador", "jugadores"), "1 jugador");
  });

  it("preserves custom formatted numbers while pluralizing by numeric count", () => {
    assert.equal(
      formatCount(1000, "valor posible", "valores posibles", "1 000"),
      "1 000 valores posibles",
    );
    assert.equal(
      formatCount(1, "valor posible", "valores posibles", "1"),
      "1 valor posible",
    );
  });
});
