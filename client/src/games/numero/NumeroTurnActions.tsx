import { useState } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import type { NumeroPrivateState, NumeroSnapshot } from "../../net/types.ts";
import { NumeroNumberForm } from "./NumeroNumberForm.tsx";
import { describeValues, type SendGameAction } from "./numeroText.ts";

interface NumeroTurnActionsProps {
  numero: NumeroSnapshot;
  privateState: NumeroPrivateState | null;
  onSendGameAction: SendGameAction;
}

/** Actions for the player whose turn it is: ask (then wait for quorum) or guess. */
export function NumeroTurnActions({
  numero,
  privateState,
  onSendGameAction,
}: NumeroTurnActionsProps) {
  const [guessing, setGuessing] = useState(false);
  const suggestions = privateState?.suggestions ?? [];
  const { minNumber, maxNumber, step } = numero.config;

  if (numero.asked) {
    return (
      <Banner variant="info">
        <span>
          Esperando que los demás confirmen «Siguiente» (
          {numero.nextConfirmedIds.length}/{numero.nextNeeded}).
        </span>
      </Banner>
    );
  }

  return (
    <Card variant="info" aria-label="Tu turno">
      <div className="card-header">
        <h3 className="card-title">¡Es tu turno!</h3>
      </div>
      <p className="muted-text">
        Pregunta en voz alta a los demás para deducir tu número, o arriesga un
        intento.
      </p>
      {suggestions.length > 0 && (
        <div className="stack-xs">
          <span className="section-eyebrow">Preguntas sugeridas</span>
          <ul className="numero-suggestions">
            {suggestions.map((text) => (
              <li key={text} className="numero-suggestion">
                {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="button-row-2">
        <Button size="lg" onClick={() => onSendGameAction("ask_done")}>
          Ya pregunté
        </Button>
        <Button
          size="lg"
          variant={guessing ? "warning" : "secondary"}
          aria-pressed={guessing}
          onClick={() => setGuessing((prev) => !prev)}
        >
          Adivinar
        </Button>
      </div>
      {guessing && (
        <NumeroNumberForm
          inputId="numero-guess-input"
          label={`Tu número (${describeValues(minNumber, maxNumber, step)})`}
          submitLabel="Confirmar"
          min={minNumber}
          max={maxNumber}
          step={step}
          onSubmit={(number) => onSendGameAction("guess", { number })}
        />
      )}
    </Card>
  );
}
