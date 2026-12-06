import { useState } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import {
  SpectrumEndpoints,
  SpectrumSlider,
} from "../../components/SpectrumSlider.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type { OndaPrivateState, PartyRoomSnapshot } from "../../net/types.ts";
import {
  countConnectedLocked,
  isOndaSpectator,
  nameOf,
  type SendGameAction,
} from "./ondaText.ts";
import {
  OndaGraceBanner,
  OndaLockStatusCard,
  OndaMatchBar,
  OndaSpectatorBanner,
  OndaSpectrumStatusCard,
  OndaTurnTimer,
} from "./OndaSharedCards.tsx";

interface OndaGuessingScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
  onSendGameAction: SendGameAction;
}

function ClueGiverReminderCard({
  leftLabel,
  rightLabel,
  target,
}: {
  leftLabel: string;
  rightLabel: string;
  target: number | null;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">Tu pista está en juego</span>
          <h2 className="card-title">El grupo está eligiendo</h2>
        </div>
        {target !== null && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setVisible((prev) => !prev)}
          >
            {visible ? "Ocultar objetivo" : "Ver objetivo"}
          </Button>
        )}
      </div>

      {visible && target !== null ? (
        <SpectrumSlider
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          value={target}
          target={target}
          readOnly
          valueLabel="Tu objetivo secreto"
        />
      ) : (
        <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />
      )}

      <p className="muted-text">
        Espera sin dar pistas adicionales mientras los demás fijan su posición.
      </p>
    </Card>
  );
}

function GuesserSliderCard({
  leftLabel,
  rightLabel,
  clueGiverName,
  isLocked,
  lockedGuess,
  lockedCount,
  eligibleCount,
  onLock,
}: {
  leftLabel: string;
  rightLabel: string;
  clueGiverName: string;
  isLocked: boolean;
  lockedGuess: number | null;
  lockedCount: number;
  eligibleCount: number;
  onLock: (value: number) => void;
}) {
  const [draft, setDraft] = useState(50);
  const displayedValue = isLocked && lockedGuess !== null ? lockedGuess : draft;

  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">Pista de {clueGiverName}</span>
          <h2 className="card-title">
            {isLocked ? "Posición fijada" : "Ubica tu respuesta"}
          </h2>
        </div>
        {isLocked && <span className="badge badge-success">Posición fijada</span>}
      </div>

      <SpectrumSlider
        leftLabel={leftLabel}
        rightLabel={rightLabel}
        value={displayedValue}
        onChange={setDraft}
        disabled={isLocked}
        valueLabel={isLocked ? "Tu posición fijada" : "Tu posición"}
      />

      {isLocked ? (
        <Banner variant="success">
          <span>
            ¡Posición fijada en {displayedValue}! Esperando al resto (
            {lockedCount} de {eligibleCount} fijaron).
          </span>
        </Banner>
      ) : (
        <div className="stack-sm">
          <p className="field-helper">
            Mueve el control todo lo que quieras hasta pulsar «Fijar». Nadie
            verá tu posición hasta la revelación.
          </p>
          <Button size="lg" block onClick={() => onLock(draft)}>
            Fijar
          </Button>
        </div>
      )}
    </Card>
  );
}

function guessingBadge(
  isSpectator: boolean,
  isClueGiver: boolean,
  isLocked: boolean,
): string {
  if (isSpectator) return "Espectador";
  if (isClueGiver) return "Das la pista";
  return isLocked ? "Fijado" : "Adivinando";
}

export function OndaGuessingScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: OndaGuessingScreenProps) {
  const { onda } = roomState;
  const clocks = useTurnClocks(onda);
  const isSpectator = isOndaSpectator(onda, mySessionId, privateState);
  const isClueGiver = !isSpectator && onda.clueGiverSessionId === mySessionId;
  const clueGiverName = nameOf(roomState, onda.clueGiverSessionId);
  const lockedCount = countConnectedLocked(roomState);
  const isLocked =
    onda.lockedGuesserIds.includes(mySessionId) ||
    typeof privateState?.myLockedGuess === "number";

  return (
    <div className="stack-lg">
      <OndaMatchBar
        onda={onda}
        badge={guessingBadge(isSpectator, isClueGiver, isLocked)}
      />
      {clocks.graceMs !== null && onda.clueGiverSessionId && (
        <OndaGraceBanner playerName={clueGiverName} graceMs={clocks.graceMs} />
      )}
      {isSpectator && <OndaSpectatorBanner />}
      {clocks.turnMs !== null && (
        <OndaTurnTimer
          remainingMs={clocks.turnMs}
          totalSeconds={onda.turnSecondsTotal}
          lockedCount={lockedCount}
          eligibleCount={onda.eligibleGuesserCount}
        />
      )}
      {isSpectator ? (
        <OndaSpectrumStatusCard
          eyebrow={`Pista de ${clueGiverName}`}
          title="El grupo está adivinando"
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
        >
          <p className="muted-text">
            Las posiciones permanecen ocultas hasta que todos fijen o termine el
            tiempo.
          </p>
        </OndaSpectrumStatusCard>
      ) : isClueGiver ? (
        <ClueGiverReminderCard
          key={onda.turnNumber}
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
          target={privateState?.target ?? null}
        />
      ) : (
        <GuesserSliderCard
          key={onda.turnNumber}
          leftLabel={onda.spectrumLeft}
          rightLabel={onda.spectrumRight}
          clueGiverName={clueGiverName}
          isLocked={isLocked}
          lockedGuess={privateState?.myLockedGuess ?? null}
          lockedCount={lockedCount}
          eligibleCount={onda.eligibleGuesserCount}
          onLock={(value) => onSendGameAction("lock_guess", { value })}
        />
      )}
      <OndaLockStatusCard roomState={roomState} mySessionId={mySessionId} />
    </div>
  );
}
