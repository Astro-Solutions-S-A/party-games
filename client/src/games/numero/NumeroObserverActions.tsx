import { Button } from "../../components/Button.tsx";
import type { NumeroSnapshot } from "../../net/types.ts";
import type { SendGameAction } from "./numeroText.ts";

interface NumeroObserverActionsProps {
  numero: NumeroSnapshot;
  mySessionId: string;
  isParticipant: boolean;
  turnPlayerName: string;
  onSendGameAction: SendGameAction;
}

/** What everyone except the player in turn sees: answer verbally and confirm «Siguiente». */
export function NumeroObserverActions({
  numero,
  mySessionId,
  isParticipant,
  turnPlayerName,
  onSendGameAction,
}: NumeroObserverActionsProps) {
  const confirmed = numero.nextConfirmedIds.includes(mySessionId);
  const progress = `${numero.nextConfirmedIds.length}/${numero.nextNeeded}`;

  if (!isParticipant) return null;

  return (
    <div className="stack-xs">
      <p className="field-helper">
        {numero.asked
          ? `${turnPlayerName} ya preguntó. Confirma para pasar al siguiente turno.`
          : `Responde en voz alta a ${turnPlayerName} y confirma cuando termine.`}
      </p>
      <Button
        size="lg"
        block
        disabled={!numero.asked || confirmed}
        onClick={() => onSendGameAction("confirm_next")}
      >
        {confirmed ? `Confirmado (${progress})` : `Siguiente (${progress})`}
      </Button>
    </div>
  );
}
