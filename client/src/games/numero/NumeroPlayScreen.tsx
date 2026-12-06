import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import type {
  NumeroPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { NumeroGraceBanner } from "./NumeroGraceBanner.tsx";
import { NumeroGuessNotice } from "./NumeroGuessNotice.tsx";
import { NumeroNumbersCard } from "./NumeroNumbersCard.tsx";
import { NumeroObserverActions } from "./NumeroObserverActions.tsx";
import { NumeroTurnStartCard } from "./NumeroTurnStartCard.tsx";
import { NumeroSpectatorBanner } from "./NumeroSpectatorBanner.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";
import { NumeroTimer } from "./NumeroTimer.tsx";
import { NumeroTurnActions } from "./NumeroTurnActions.tsx";
import { activeGuessNotice, nameOf, type SendGameAction } from "./numeroText.ts";
import { useTurnClocks } from "./useTurnClocks.ts";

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

function TurnTimerCard({
  numero,
  remainingMs,
  title,
}: {
  numero: PartyRoomSnapshot["numero"];
  remainingMs: number;
  title: string;
}) {
  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
        <span className="pill pill-muted">Turno {numero.turnNumber}</span>
      </div>
      <NumeroTimer remainingMs={remainingMs} totalSeconds={numero.turnSecondsTotal} />
    </Card>
  );
}

function TurnSection({
  roomState,
  mySessionId,
  privateState,
  startsInMs,
  onSendGameAction,
}: NumeroPlayScreenProps & { startsInMs: number | null }) {
  const { numero } = roomState;
  const turnId = numero.currentTurnSessionId;
  const isParticipant = numero.playerIds.includes(mySessionId);
  const isMyTurn = isParticipant && turnId === mySessionId;
  const holderName = nameOf(roomState, turnId);

  if (turnId === "") return <WaitingTurnCard />;
  if (startsInMs !== null) {
    return (
      <NumeroTurnStartCard
        isMyTurn={isMyTurn}
        holderName={holderName}
        startsInMs={startsInMs}
      />
    );
  }
  if (isMyTurn) {
    return (
      <NumeroTurnActions
        key={numero.turnNumber}
        numero={numero}
        privateState={privateState}
        onSendGameAction={onSendGameAction}
      />
    );
  }
  return (
    <NumeroObserverActions
      numero={numero}
      mySessionId={mySessionId}
      isParticipant={isParticipant}
      turnPlayerName={holderName}
      onSendGameAction={onSendGameAction}
    />
  );
}

export function NumeroPlayScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: NumeroPlayScreenProps) {
  const { numero } = roomState;
  const clocks = useTurnClocks(numero);
  const remainingMs = clocks.turnMs;
  const notice = activeGuessNotice(numero.lastGuess, clocks.serverNow);
  const turnId = numero.currentTurnSessionId;
  const isParticipant = numero.playerIds.includes(mySessionId);
  const isMyTurn = isParticipant && turnId === mySessionId;
  const resolveName = (id: string) => nameOf(roomState, id);

  return (
    <div className="stack-lg">
      <NumeroThemeBar
        numero={numero}
        extra={`Ronda ${numero.currentRound}/${numero.config.maxRounds}`}
      />
      {remainingMs !== null && (
        <TurnTimerCard
          numero={numero}
          remainingMs={remainingMs}
          title={isMyTurn ? "Tu turno" : `Turno de ${resolveName(turnId)}`}
        />
      )}
      {notice && (
        <NumeroGuessNotice
          guess={notice}
          config={numero.config}
          mySessionId={mySessionId}
        />
      )}
      {!isParticipant && <NumeroSpectatorBanner />}
      {clocks.graceMs !== null && turnId !== "" && !isMyTurn && (
        <NumeroGraceBanner
          playerName={resolveName(turnId)}
          graceMs={clocks.graceMs}
        />
      )}
      {isParticipant && numero.retiredIds.includes(mySessionId) && (
        <Banner variant="success">
          <span>Ya adivinaste tu número. Sigues respondiendo a los demás.</span>
        </Banner>
      )}
      <TurnSection
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={privateState}
        startsInMs={clocks.startsInMs}
        onSendGameAction={onSendGameAction}
      />
      <NumeroNumbersCard
        numero={numero}
        mySessionId={mySessionId}
        privateState={privateState}
        nameOf={resolveName}
      />
    </div>
  );
}
