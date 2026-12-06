import { useEffect, useState } from "react";
import type { NumeroLastGuessSnapshot } from "../../net/types.ts";

export const GUESS_NOTICE_MS = 8000;

/**
 * Returns the latest guess for a few seconds after it happens. The seq present
 * when the screen mounts is the baseline, so reloads do not replay old guesses.
 */
export function useGuessNotice(
  lastGuess: NumeroLastGuessSnapshot,
): NumeroLastGuessSnapshot | null {
  const [baselineSeq] = useState(lastGuess.seq);
  const [expiredSeq, setExpiredSeq] = useState(0);
  const { seq } = lastGuess;

  useEffect(() => {
    if (seq === 0 || seq === baselineSeq) return;
    const timer = window.setTimeout(() => setExpiredSeq(seq), GUESS_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [seq, baselineSeq]);

  return seq > 0 && seq !== baselineSeq && seq !== expiredSeq ? lastGuess : null;
}
