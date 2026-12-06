/**
 * Returns the Spanish singular form when |count| === 1, otherwise the plural form.
 */
export function pluralize(
  count: number,
  singular: string,
  plural: string,
): string {
  return Math.abs(count) === 1 ? singular : plural;
}

/**
 * Formats a numeric count alongside its properly pluralized Spanish noun/adjective.
 * Pass `formatted` when the number should be displayed with custom locale formatting.
 */
export function formatCount(
  count: number,
  singular: string,
  plural: string,
  formatted?: string,
): string {
  return `${formatted ?? String(count)} ${pluralize(count, singular, plural)}`;
}
