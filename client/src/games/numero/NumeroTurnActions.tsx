import { useState } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import type { NumeroSnapshot } from "../../net/types.ts";
import { NumeroNumberForm } from "./NumeroNumberForm.tsx";
import { describeValues, type SendGameAction } from "./numeroText.ts";

interface NumeroTurnActionsProps {
  numero: NumeroSnapshot;
  onSendGameAction: SendGameAction;
}

/** Actions for the player whose turn it is: ask (then wait for quorum) or guess. */
export function NumeroTurnActions({
  numero,
  onSendGameAction,
}: NumeroTurnActionsProps) {
  const [guessing, setGuessing] = useState(false);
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
    <div className="stack-sm">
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
    </div>
  );
}
