import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { VoteTallyChips } from "../../components/VoteTallyChips.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";

interface ImpostorGuessScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onGuessSecret: (guess: string) => void;
  onSkipGuess: () => void;
}

function ImpostorGuessFormCard({
  onGuessSecret,
  onSkipGuess,
}: {
  onGuessSecret: (guess: string) => void;
  onSkipGuess: () => void;
}) {
  const [guess, setGuess] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = guess.trim();
    if (!trimmed) {
      setLocalError("Escribe tu respuesta para intentar adivinar el secreto.");
      return;
    }
    setLocalError(null);
    onGuessSecret(trimmed);
  };

  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Tu última oportunidad</h3>
        <span className="badge badge-danger">1 intento</span>
      </div>
      <p className="muted-text">
        Escribe cuál crees que era el secreto de la ronda. Si aciertas, robas
        los puntos de la ronda.
      </p>

      <form className="stack-md" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field-label" htmlFor="impostor-guess-input">
            ¿Cuál era el secreto?
          </label>
          <input
            id="impostor-guess-input"
            className="input"
            type="text"
            placeholder="Escribe tu intento…"
            maxLength={80}
            value={guess}
            onChange={(event) => {
              setGuess(event.target.value);
              if (localError) setLocalError(null);
            }}
            autoFocus
          />
          {localError && <span className="field-error">{localError}</span>}
        </div>

        <div className="stack-sm">
          <Button
            type="submit"
            size="lg"
            block
            disabled={guess.trim().length === 0}
          >
            Intentar adivinar
          </Button>
          <Button variant="ghost" block onClick={onSkipGuess}>
            No lo sé · Rendirse
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ImpostorGuessScreen({
  roomState,
  mySessionId,
  privateState,
  onGuessSecret,
  onSkipGuess,
}: ImpostorGuessScreenProps) {
  const { lastVoteOutcome, config } = roomState.impostor;
  const isImpostor =
    privateState?.role === "impostor" ||
    lastVoteOutcome.ejectedSessionId === mySessionId;

  return (
    <div className="stack-lg">
      <Card variant="impostor">
        <span className="section-eyebrow">¡Impostor descubierto!</span>
        <h2 className="reveal-title">
          {lastVoteOutcome.ejectedName || "El impostor"} era el IMPOSTOR
        </h2>
        <p className="muted-text">
          Tiene una última oportunidad: si adivina el secreto exacto, roba{" "}
          <strong>
            {formatCount(config.pointsImpostorSteal, "punto", "puntos")}
          </strong>
          .
        </p>
        <VoteTallyChips tallies={lastVoteOutcome.tallies} />
      </Card>

      {isImpostor ? (
        <ImpostorGuessFormCard
          onGuessSecret={onGuessSecret}
          onSkipGuess={onSkipGuess}
        />
      ) : (
        <Card className="text-center">
          <div className="waiting-box">
            <span className="spinner" aria-hidden="true" />
            <h3 className="card-title">
              Esperando a {lastVoteOutcome.ejectedName || "el impostor"}…
            </h3>
            <p className="muted-text">
              Está intentando adivinar el secreto para robar los puntos de la
              ronda.
            </p>
            {privateState?.secret && (
              <div className="secret-pill">
                Secreto de la ronda: <strong>{privateState.secret}</strong>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
