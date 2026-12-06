import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import type { NumeroSnapshot } from "../../net/types.ts";
import type { SendGameAction } from "./numeroText.ts";

interface NumeroObserverActionsProps {
  numero: NumeroSnapshot;
  mySessionId: string;
  isParticipant: boolean;
  turnPlayerName: string;
  onSendGameAction: SendGameAction;
}

/** What everyone except the player in turn sees: wait, answer verbally, confirm «Siguiente». */
export function NumeroObserverActions({
  numero,
  mySessionId,
  isParticipant,
  turnPlayerName,
  onSendGameAction,
}: NumeroObserverActionsProps) {
  const confirmed = numero.nextConfirmedIds.includes(mySessionId);
  const progress = `${numero.nextConfirmedIds.length}/${numero.nextNeeded}`;

  if (!isParticipant) {
    return (
      <Banner variant="info">
        <span>No participas en esta partida; solo observas.</span>
      </Banner>
    );
  }

  return (
    <Card aria-label="Turno de otro jugador">
      <div className="card-header">
        <h3 className="card-title">Turno de {turnPlayerName}</h3>
        {numero.asked && <span className="pill pill-primary">{progress}</span>}
      </div>
      <p className="muted-text">
        {numero.asked
          ? `${turnPlayerName} ya preguntó. Confirma cuando hayas respondido para pasar al siguiente turno.`
          : `Responde en voz alta a las preguntas de ${turnPlayerName}. Podrás confirmar «Siguiente» cuando termine de preguntar.`}
      </p>
      <Button
        size="lg"
        block
        disabled={!numero.asked || confirmed}
        onClick={() => onSendGameAction("confirm_next")}
      >
        {confirmed ? `Confirmado (${progress})` : `Siguiente (${progress})`}
      </Button>
    </Card>
  );
}
