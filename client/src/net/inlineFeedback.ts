/** Server error codes about rejected entry-pool submissions (Impostor words, El número questions). */
const ENTRY_FEEDBACK_CODES = new Set([
  "SUBMISSION_PARTIAL",
  "EMPTY_ENTRY",
  "ENTRY_INVALID",
  "ENTRY_DUPLICATE",
  "ENTRY_LIMIT_REACHED",
  "QUESTION_INVALID",
  "QUESTION_DUPLICATE",
  "QUESTION_LIMIT_REACHED",
]);

/** Message to show inline under an entry input, or null when the error is not about entries. */
export function entryFeedbackFor(
  errorMessage: string | null,
  errorCode: string | null,
): string | null {
  return errorMessage && errorCode && ENTRY_FEEDBACK_CODES.has(errorCode)
    ? errorMessage
    : null;
}
