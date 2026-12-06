import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import type {
  NumeroPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { NumeroGuessNotice } from "./NumeroGuessNotice.tsx";
import { NumeroNumbersCard } from "./NumeroNumbersCard.tsx";
import { NumeroObserverActions } from "./NumeroObserverActions.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";
import { NumeroTimer } from "./NumeroTimer.tsx";
import { NumeroTurnActions } from "./NumeroTurnActions.tsx";
import { nameOf, type SendGameAction } from "./numeroText.ts";
import { useGuessNotice } from "./useGuessNotice.ts";
import { useTurnRemaining } from "./useTurnRemaining.ts";

interface NumeroPlayScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: NumeroPrivateState | null;
  onSendGameAction: SendGameAction;
}

function WaitingTurnCard() {
  return (
    <Card className="text-center">
      <div className="waiting-box">
        <span className="spinner" aria-hidden="true" />
        <p className="muted-text">Preparando el siguiente turno…</p>
      </div>
    </Card>
  );
}

export function NumeroPlayScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: NumeroPlayScreenProps) {
  const { numero } = roomState;
  const remainingMs = useTurnRemaining(numero);
  const notice = useGuessNotice(numero.lastGuess);
  const turnId = numero.currentTurnSessionId;
  const isParticipant = numero.playerIds.includes(mySessionId);
  const isMyTurn = isParticipant && turnId === mySessionId;
  const resolveName = (id: string) => nameOf(roomState, id);

  return (
    <div className="stack-lg">
      <NumeroThemeBar
        numero={numero}
        extra={`Vuelta ${numero.currentRound}/${numero.config.maxRounds}`}
      />
      {remainingMs !== null && (
        <Card>
          <div className="card-header">
            <h3 className="card-title">
              {isMyTurn ? "Tu turno" : `Turno de ${resolveName(turnId)}`}
            </h3>
            <span className="pill pill-muted">Turno {numero.turnNumber}</span>
          </div>
          <NumeroTimer remainingMs={remainingMs} totalSeconds={numero.turnSecondsTotal} />
        </Card>
      )}
      {notice && (
        <NumeroGuessNotice
          guess={notice}
          config={numero.config}
          mySessionId={mySessionId}
        />
      )}
      {isParticipant && numero.retiredIds.includes(mySessionId) && (
        <Banner variant="success">
          <span>Ya adivinaste tu número. Sigues respondiendo a los demás.</span>
        </Banner>
      )}
      {turnId === "" ? (
        <WaitingTurnCard />
      ) : isMyTurn ? (
        <NumeroTurnActions
          key={numero.turnNumber}
          numero={numero}
          privateState={privateState}
          onSendGameAction={onSendGameAction}
        />
      ) : (
        <NumeroObserverActions
          numero={numero}
          mySessionId={mySessionId}
          isParticipant={isParticipant}
          turnPlayerName={resolveName(turnId)}
          onSendGameAction={onSendGameAction}
        />
      )}
      <NumeroNumbersCard
        numero={numero}
        mySessionId={mySessionId}
        privateState={privateState}
        nameOf={resolveName}
      />
    </div>
  );
}
