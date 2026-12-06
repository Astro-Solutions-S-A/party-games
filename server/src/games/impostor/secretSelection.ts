import { normalizeText } from "../shared/utils.js";
import { IMPOSTOR_CATEGORIES, getPresetCategoryById } from "./categories.js";

export interface PoolEntry {
  authorSessionId: string;
  text: string;
}

export const MAX_ENTRIES_PER_PLAYER = 5;
export const MAX_ENTRY_LENGTH = 40;
export const MAX_ENTRY_WORDS = 4;

export interface SecretSelectionOptions {
  submissions: readonly PoolEntry[];
  impostorSessionId: string;
  presetCategoryId: string;
  presetMode: string;
  random?: () => number;
}

function getSafeEntriesExcluding(
  entries: readonly string[],
  excludedNormalized: ReadonlySet<string>,
): string[] {
  const filtered = entries.filter(
    (text) => !excludedNormalized.has(normalizeText(text)),
  );
  return filtered.length > 0 ? filtered : [...entries];
}

function buildCandidatePool(
  options: SecretSelectionOptions,
  impostorNormalized: ReadonlySet<string>,
): string[] {
  const nonImpostorEntries = options.submissions
    .filter((entry) => entry.authorSessionId !== options.impostorSessionId)
    .map((entry) => entry.text);
  const preferredPlayerEntries = getSafeEntriesExcluding(
    nonImpostorEntries,
    impostorNormalized,
  );

  const preset = getPresetCategoryById(options.presetCategoryId);
  const safePresetEntries = preset
    ? getSafeEntriesExcluding(preset.entries, impostorNormalized)
    : [];

  if (options.presetMode === "complement" && safePresetEntries.length > 0) {
    return [...preferredPlayerEntries, ...safePresetEntries];
  }
  if (preferredPlayerEntries.length > 0) {
    return preferredPlayerEntries;
  }
  if (safePresetEntries.length > 0) {
    return safePresetEntries;
  }
  return getSafeEntriesExcluding(IMPOSTOR_CATEGORIES[0].entries, impostorNormalized);
}

/**
 * Pure helper implementing ADR-003 secret selection:
 * draws a secret from the pool EXCLUDING entries submitted by the impostor,
 * applying the preset category as fallback or complement.
 */
export function selectSecretForImpostor(options: SecretSelectionOptions): string {
  const random = options.random ?? Math.random;
  const impostorNormalized = new Set(
    options.submissions
      .filter((entry) => entry.authorSessionId === options.impostorSessionId)
      .map((entry) => normalizeText(entry.text)),
  );

  const pool = buildCandidatePool(options, impostorNormalized);
  const index = Math.floor(random() * pool.length);
  return pool[index];
}
