import { useState } from "react";
import { Button } from "../../components/Button.tsx";
import { CollapsiblePlayerList } from "../../components/CollapsiblePlayerList.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import {
  SpectrumEndpoints,
  SpectrumSlider,
} from "../../components/SpectrumSlider.tsx";
import { TurnSpotlight } from "../../components/TurnSpotlight.tsx";
import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type { OndaPrivateState, PartyRoomSnapshot } from "../../net/types.ts";
import { isOndaSpectator, nameOf, type SendGameAction } from "./ondaText.ts";
import {
  OndaCluePlayersList,
  OndaGraceBanner,
  OndaMatchBar,
  OndaSpectatorBanner,
} from "./OndaSharedCards.tsx";

interface OndaClueScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
  onSendGameAction: SendGameAction;
}

function ClueTargetPreview({
  hidden,
  leftLabel,
  rightLabel,
  target,
}: {
  hidden: boolean;
  leftLabel: string;
  rightLabel: string;
  target: number | null;
}) {
  if (hidden) {
    return (
      <div className="onda-hidden-target">
        <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />
        <p className="muted-text text-center">
          Objetivo oculto para proteger tu pantalla.
        </p>
      </div>
    );
  }
  if (target === null) {
    return (
      <div className="waiting-box">
        <span className="spinner spinner-sm" aria-hidden="true" />
        <p className="muted-text">Recibiendo tu objetivo secreto…</p>
      </div>
    );
  }
  return (
    <SpectrumSlider
      leftLabel={leftLabel}
      rightLabel={rightLabel}
      value={target}
      target={target}
      readOnly
      valueLabel="Objetivo secreto"
    />
  );
}

function ClueGiverSpotlight({
  leftLabel,
  rightLabel,
  target,
  redrawUsed,
  turnMs,
  turnSecondsTotal,
  onRedraw,
  onStartGuessing,
}: {
  leftLabel: string;
  rightLabel: string;
  target: number | null;
  redrawUsed: boolean;
  turnMs: number | null;
  turnSecondsTotal: number;
  onRedraw: () => void;
  onStartGuessing: () => void;
}) {
  const [hidden, setHidden] = useState(false);

  return (
    <TurnSpotlight
      eyebrow="Tu turno · Das la pista"
      title="Da una pista en voz alta"
      isMyTurn
      headerAction={
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setHidden((prev) => !prev)}
        >
          {hidden ? "Mostrar objetivo" : "Ocultar objetivo"}
        </Button>
      }
      meta={
        turnMs !== null ? (
          <TurnTimerBar
            remainingMs={turnMs}
            totalSeconds={turnSecondsTotal}
            ariaLabel="Tiempo para dar la pista"
            compact
          />
        ) : undefined
      }
      hero={
        <ClueTargetPreview
          hidden={hidden}
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          target={target}
        />
      }
      actions={
        <div className="stack-sm">
          <Button
            size="lg"
            block
            disabled={target === null}
            onClick={onStartGuessing}
          >
            Ya di mi pista · Iniciar tiempo
          </Button>
          <Button
            variant="secondary"
            block
            disabled={redrawUsed}
            onClick={onRedraw}
          >
            {redrawUsed ? "Cambio de espectro usado" : "Cambiar espectro"}
          </Button>
        </div>
      }
    />
  );
}

function GuesserClueSpotlight({
  clueGiverName,
  leftLabel,
  rightLabel,
  turnMs,
  turnSecondsTotal,
}: {
  clueGiverName: string;
  leftLabel: string;
  rightLabel: string;
  turnMs: number | null;
  turnSecondsTotal: number;
}) {
  return (
    <TurnSpotlight
      eyebrow="Fase de pista"
      title={`Escucha a ${clueGiverName}`}
      badge="Esperando pista"
      badgeTone="amber"
      meta={
        <>
          {turnMs !== null && (
            <TurnTimerBar
              remainingMs={turnMs}
              totalSeconds={turnSecondsTotal}
              ariaLabel="Tiempo para dar la pista"
              compact
            />
          )}
          <p className="field-helper">
            El tiempo para adivinar empezará cuando {clueGiverName} pulse el
            botón o termine la cuenta regresiva.
          </p>
        </>
      }
      hero={
        <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />
      }
      actions={
        <div className="spotlight-waiting-inline">
          <span className="spinner spinner-sm" aria-hidden="true" />
          <span className="muted-text">
            <strong>{clueGiverName}</strong> está pensando una pista en voz
            alta…
          </span>
        </div>
      }
    />
  );
}

export function OndaClueScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: OndaClueScreenProps) {
  const { onda } = roomState;
  const clocks = useTurnClocks(onda);
  const isSpectator = isOndaSpectator(onda, mySessionId, privateState);
  const isClueGiver = !isSpectator && onda.clueGiverSessionId === mySessionId;
  const clueGiverName = nameOf(roomState, onda.clueGiverSessionId);
  const myScore = roomState.playersById[mySessionId]?.score ?? 0;

  return (
    <div className="stack-md">
      <OndaMatchBar
        onda={onda}
        badge={
          isSpectator ? "Espectador" : isClueGiver ? "Das la pista" : "Adivinas"
        }
      />
      {clocks.graceMs !== null && onda.clueGiverSessionId && (
        <OndaGraceBanner playerName={clueGiverName} graceMs={clocks.graceMs} />
      )}
      {isClueGiver ? (
        <ClueGiverSpotlight
          key={onda.turnNumber}
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
          target={privateState?.target ?? null}
          redrawUsed={onda.redrawUsed}
          turnMs={clocks.turnMs}
          turnSecondsTotal={onda.turnSecondsTotal}
          onRedraw={() => onSendGameAction("redraw_spectrum")}
          onStartGuessing={() => onSendGameAction("start_guessing")}
        />
      ) : (
        <GuesserClueSpotlight
          clueGiverName={clueGiverName}
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
          turnMs={clocks.turnMs}
          turnSecondsTotal={onda.turnSecondsTotal}
        />
      )}
      <MyStatusLine
        status={
          isSpectator
            ? "Espectador"
            : isClueGiver
              ? "Das la pista"
              : "Adivinas"
        }
        tone={isClueGiver ? "amber" : "primary"}
        detail={!isSpectator && !isClueGiver ? "Esperando pista" : undefined}
        points={myScore}
      />
      {isSpectator && <OndaSpectatorBanner />}
      <CollapsiblePlayerList
        count={onda.playerIds.length}
        persistKey={`${roomState.roomCode}:la-onda:${roomState.roundNumber}`}
      >
        <OndaCluePlayersList roomState={roomState} mySessionId={mySessionId} />
      </CollapsiblePlayerList>
    </div>
  );
}
