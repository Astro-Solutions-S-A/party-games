/**
 * Fisher-Yates shuffle returning a new array without mutating the input.
 */
export function shuffleArray<T>(
  items: readonly T[],
  random: () => number = Math.random,
): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Normalizes Spanish text for forgiving comparisons (case, accents, extra spaces).
 */
export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Removes the first occurrence of `value` from an array-like collection (including ArraySchema).
 */
export function removeFromList<T>(
  list: { indexOf(value: T): number; splice(start: number, deleteCount: number): unknown },
  value: T,
): boolean {
  const idx = list.indexOf(value);
  if (idx === -1) {
    return false;
  }
  list.splice(idx, 1);
  return true;
}
