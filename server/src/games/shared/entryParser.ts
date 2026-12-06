import { normalizeText } from "./utils.js";

export type EntryInvalidReason = "too_long" | "too_many_words";

export interface InvalidEntry {
  text: string;
  reasons: EntryInvalidReason[];
}

export interface EntryBatchOptions {
  maxLength: number;
  maxWords: number;
  remainingCapacity: number;
  existingNormalized: ReadonlySet<string>;
}

export interface EntryBatchResult {
  rawCount: number;
  accepted: string[];
  invalid: InvalidEntry[];
  duplicates: string[];
  overLimit: string[];
}

const ENTRY_DELIMITERS = /[,;\r\n]+/;

/**
 * Splits a raw submission string on commas, semicolons, and line breaks,
 * trims each piece, collapses internal whitespace, and drops empty pieces.
 */
export function splitAndCleanEntries(rawText: string): string[] {
  return rawText
    .split(ENTRY_DELIMITERS)
    .map((piece) => piece.trim().replace(/\s+/g, " "))
    .filter((piece) => piece.length > 0);
}

/**
 * Counts words in an already trimmed, single-spaced entry.
 */
export function countWords(cleanText: string): number {
  const trimmed = cleanText.trim();
  if (trimmed.length === 0) {
    return 0;
  }
  return trimmed.split(/\s+/).length;
}

/**
 * Validates a single cleaned entry against character length and word count limits.
 */
export function validateSingleEntry(
  text: string,
  maxLength: number,
  maxWords: number,
): EntryInvalidReason[] {
  const reasons: EntryInvalidReason[] = [];
  if (text.length > maxLength) {
    reasons.push("too_long");
  }
  if (countWords(text) > maxWords) {
    reasons.push("too_many_words");
  }
  return reasons;
}

/**
 * Parses and validates a batch of entries against format rules, room/batch
 * duplicates (case- and accent-insensitive), and remaining per-player capacity.
 */
export function parseEntryBatch(
  rawText: string,
  options: EntryBatchOptions,
): EntryBatchResult {
  const pieces = splitAndCleanEntries(rawText);
  const seen = new Set<string>(options.existingNormalized);
  const capacity = Math.max(0, options.remainingCapacity);

  const accepted: string[] = [];
  const invalid: InvalidEntry[] = [];
  const duplicates: string[] = [];
  const overLimit: string[] = [];

  for (const piece of pieces) {
    const reasons = validateSingleEntry(piece, options.maxLength, options.maxWords);
    if (reasons.length > 0) {
      invalid.push({ text: piece, reasons });
      continue;
    }

    const normalized = normalizeText(piece);
    if (seen.has(normalized)) {
      duplicates.push(piece);
      continue;
    }

    if (accepted.length >= capacity) {
      overLimit.push(piece);
      continue;
    }

    accepted.push(piece);
    seen.add(normalized);
  }

  return {
    rawCount: pieces.length,
    accepted,
    invalid,
    duplicates,
    overLimit,
  };
}
