import { useState } from "react";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import {
  SpectrumEndpoints,
  SpectrumSlider,
} from "../../components/SpectrumSlider.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type { OndaPrivateState, PartyRoomSnapshot } from "../../net/types.ts";
import { isOndaSpectator, nameOf, type SendGameAction } from "./ondaText.ts";
import {
  OndaGraceBanner,
  OndaMatchBar,
  OndaSpectatorBanner,
  OndaSpectrumStatusCard,
  OndaTurnTimer,
} from "./OndaSharedCards.tsx";

interface OndaClueScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
  onSendGameAction: SendGameAction;
}

interface ClueGiverCardProps {
  leftLabel: string;
  rightLabel: string;
  target: number | null;
  redrawUsed: boolean;
  onRedraw: () => void;
  onStartGuessing: () => void;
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

function ClueGiverCard({
  leftLabel,
  rightLabel,
  target,
  redrawUsed,
  onRedraw,
  onStartGuessing,
}: ClueGiverCardProps) {
  const [hidden, setHidden] = useState(false);

  return (
    <Card className="onda-clue-card">
      <div className="card-header">
        <div>
          <span className="section-eyebrow">Tu turno · Das la pista</span>
          <h2 className="card-title">Da una pista en voz alta</h2>
        </div>
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setHidden((prev) => !prev)}
        >
          {hidden ? "Mostrar objetivo" : "Ocultar objetivo"}
        </Button>
      </div>

      <ClueTargetPreview
        hidden={hidden}
        leftLabel={leftLabel}
        rightLabel={rightLabel}
        target={target}
      />

      <p className="muted-text">
        Di una palabra o concepto en voz alta que ubique el objetivo en este
        espectro, sin mencionar números ni señalar la pantalla.
      </p>

      <div className="stack-sm">
        <Button size="lg" block disabled={target === null} onClick={onStartGuessing}>
          Ya di mi pista · Iniciar tiempo
        </Button>
        <Button variant="secondary" block disabled={redrawUsed} onClick={onRedraw}>
          {redrawUsed ? "Cambio de espectro usado" : "Cambiar espectro"}
        </Button>
      </div>
    </Card>
  );
}

function clueTimerHelper(isClueGiver: boolean, clueGiverName: string): string {
  if (isClueGiver) {
    return "Si termina la cuenta regresiva, el tiempo para adivinar empezará automáticamente y ya no podrás cambiar el espectro.";
  }
  return `El tiempo para adivinar empezará cuando ${clueGiverName} pulse el botón o termine la cuenta regresiva.`;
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

  return (
    <div className="stack-lg">
      <OndaMatchBar
        onda={onda}
        badge={isSpectator ? "Espectador" : isClueGiver ? "Das la pista" : "Adivinas"}
      />
      {clocks.graceMs !== null && onda.clueGiverSessionId && (
        <OndaGraceBanner playerName={clueGiverName} graceMs={clocks.graceMs} />
      )}
      {isSpectator && <OndaSpectatorBanner />}
      {clocks.turnMs !== null && (
        <OndaTurnTimer
          remainingMs={clocks.turnMs}
          totalSeconds={onda.turnSecondsTotal}
          label="Tiempo para dar la pista"
          pill={onda.turnSecondsTotal > 0 ? `Máx. ${onda.turnSecondsTotal} s` : undefined}
          pillTone="amber"
          helperText={clueTimerHelper(isClueGiver, clueGiverName)}
        />
      )}
      {isClueGiver ? (
        <ClueGiverCard
          key={onda.turnNumber}
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
          target={privateState?.target ?? null}
          redrawUsed={onda.redrawUsed}
          onRedraw={() => onSendGameAction("redraw_spectrum")}
          onStartGuessing={() => onSendGameAction("start_guessing")}
        />
      ) : (
        <OndaSpectrumStatusCard
          eyebrow="Fase de pista"
          title={`Escucha a ${clueGiverName}`}
          pill="Esperando pista"
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
        >
          <div className="waiting-box">
            <span className="spinner" aria-hidden="true" />
            <p className="muted-text text-center">
              <strong>{clueGiverName}</strong> está pensando una pista en voz
              alta…
            </p>
          </div>
        </OndaSpectrumStatusCard>
      )}
    </div>
  );
}
