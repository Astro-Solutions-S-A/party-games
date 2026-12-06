import { Card } from "../../components/Card.tsx";
import type {
  NumeroConfigSnapshot,
  NumeroLastGuessSnapshot,
} from "../../net/types.ts";
import { formatNumber } from "./numeroText.ts";

interface NumeroGuessNoticeProps {
  guess: NumeroLastGuessSnapshot;
  config: NumeroConfigSnapshot;
  mySessionId: string;
}

/** Dedicated card shown to everyone for a few seconds after each guess. */
export function NumeroGuessNotice({
  guess,
  config,
  mySessionId,
}: NumeroGuessNoticeProps) {
  const isMe = guess.sessionId === mySessionId;
  const who = isMe ? "Tú" : guess.name;

  return (
    <Card
      variant={guess.correct ? "success" : "warning"}
      className="numero-guess-notice"
      role="status"
      aria-live="polite"
    >
      <span className="section-eyebrow">Resultado del intento</span>
      {guess.correct ? (
        <p className="numero-guess-text">
          {isMe ? "¡Acertaste tu número!" : `¡${who} adivinó su número!`}{" "}
          <strong>+{config.pointsCorrect} pts</strong>
        </p>
      ) : (
        <p className="numero-guess-text">
          {isMe ? "Fallaste" : `${who} falló`} con{" "}
          <strong>{formatNumber(guess.value)}</strong>.{" "}
          <strong>−{config.pointsWrong} pts</strong> y termina el turno.
        </p>
      )}
    </Card>
  );
}
