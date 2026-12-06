import { useState } from "react";
import { Banner } from "../../components/Banner.tsx";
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
import {
  countConnectedLocked,
  isOndaSpectator,
  nameOf,
  type SendGameAction,
} from "./ondaText.ts";
import {
  OndaGraceBanner,
  OndaLockStatusList,
  OndaMatchBar,
  OndaSpectatorBanner,
} from "./OndaSharedCards.tsx";

interface OndaGuessingScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
  onSendGameAction: SendGameAction;
}

function GuessingMetaBar({
  turnMs,
  turnSecondsTotal,
  lockedCount,
  eligibleCount,
}: {
  turnMs: number | null;
  turnSecondsTotal: number;
  lockedCount: number;
  eligibleCount: number;
}) {
  return (
    <div className="spotlight-meta-row">
      {turnMs !== null && (
        <TurnTimerBar
          remainingMs={turnMs}
          totalSeconds={turnSecondsTotal}
          ariaLabel="Tiempo para adivinar"
          compact
        />
      )}
      <span className="pill pill-primary spotlight-progress-pill">
        {lockedCount} de {eligibleCount} fijaron
      </span>
    </div>
  );
}

function ClueGiverGuessingSpotlight({
  leftLabel,
  rightLabel,
  target,
  meta,
}: {
  leftLabel: string;
  rightLabel: string;
  target: number | null;
  meta: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <TurnSpotlight
      eyebrow="Tu pista está en juego"
      title="El grupo está eligiendo"
      headerAction={
        target !== null ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setVisible((prev) => !prev)}
          >
            {visible ? "Ocultar objetivo" : "Ver objetivo"}
          </Button>
        ) : undefined
      }
      meta={meta}
      hero={
        visible && target !== null ? (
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
        )
      }
      actions={
        <p className="muted-text">
          Espera sin dar pistas adicionales mientras los demás fijan su
          posición.
        </p>
      }
    />
  );
}

function GuesserSpotlight({
  leftLabel,
  rightLabel,
  clueGiverName,
  isLocked,
  lockedGuess,
  lockedCount,
  eligibleCount,
  meta,
  onLock,
}: {
  leftLabel: string;
  rightLabel: string;
  clueGiverName: string;
  isLocked: boolean;
  lockedGuess: number | null;
  lockedCount: number;
  eligibleCount: number;
  meta: React.ReactNode;
  onLock: (value: number) => void;
}) {
  const [draft, setDraft] = useState(50);
  const displayedValue = isLocked && lockedGuess !== null ? lockedGuess : draft;

  return (
    <TurnSpotlight
      eyebrow={`Pista de ${clueGiverName}`}
      title={isLocked ? "Posición fijada" : "Ubica tu respuesta"}
      badge={isLocked ? "Posición fijada" : undefined}
      badgeTone="success"
      isMyTurn={!isLocked}
      meta={meta}
      hero={
        <SpectrumSlider
          leftLabel={leftLabel}
          rightLabel={rightLabel}
          value={displayedValue}
          onChange={setDraft}
          disabled={isLocked}
          valueLabel={isLocked ? "Tu posición fijada" : "Tu posición"}
        />
      }
      actions={
        isLocked ? (
          <Banner variant="success">
            <span>
              ¡Posición fijada en {displayedValue}! Esperando al resto (
              {lockedCount} de {eligibleCount} fijaron).
            </span>
          </Banner>
        ) : (
          <Button size="lg" block onClick={() => onLock(draft)}>
            Fijar
          </Button>
        )
      }
    />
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

function SpectatorGuessingSpotlight({
  clueGiverName,
  leftLabel,
  rightLabel,
  meta,
}: {
  clueGiverName: string;
  leftLabel: string;
  rightLabel: string;
  meta: React.ReactNode;
}) {
  return (
    <TurnSpotlight
      eyebrow={`Pista de ${clueGiverName}`}
      title="El grupo está adivinando"
      meta={meta}
      hero={
        <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />
      }
      actions={
        <p className="muted-text">
          Las posiciones permanecen ocultas hasta que todos fijen o termine el
          tiempo.
        </p>
      }
    />
  );
}

function guessingStatusLabel(
  isSpectator: boolean,
  isClueGiver: boolean,
  isLocked: boolean,
): { status: string; tone: "amber" | "success" | "primary" } {
  if (isSpectator) return { status: "Espectador", tone: "primary" };
  if (isClueGiver) return { status: "Das la pista", tone: "amber" };
  if (isLocked) return { status: "Fijado", tone: "success" };
  return { status: "Sin fijar", tone: "primary" };
}

function OndaGuessingSpotlightBody({
  roomState,
  privateState,
  isSpectator,
  isClueGiver,
  isLocked,
  clueGiverName,
  lockedCount,
  meta,
  onSendGameAction,
}: {
  roomState: PartyRoomSnapshot;
  privateState: OndaPrivateState | null;
  isSpectator: boolean;
  isClueGiver: boolean;
  isLocked: boolean;
  clueGiverName: string;
  lockedCount: number;
  meta: React.ReactNode;
  onSendGameAction: SendGameAction;
}) {
  const { onda } = roomState;
  if (isSpectator) {
    return (
      <SpectatorGuessingSpotlight
        clueGiverName={clueGiverName}
        leftLabel={onda.spectrumLeft}
        rightLabel={onda.spectrumRight}
        meta={meta}
      />
    );
  }
  if (isClueGiver) {
    return (
      <ClueGiverGuessingSpotlight
        key={onda.turnNumber}
        leftLabel={onda.spectrumLeft}
        rightLabel={onda.spectrumRight}
        target={privateState?.target ?? null}
        meta={meta}
      />
    );
  }
  return (
    <GuesserSpotlight
      key={onda.turnNumber}
      leftLabel={onda.spectrumLeft}
      rightLabel={onda.spectrumRight}
      clueGiverName={clueGiverName}
      isLocked={isLocked}
      lockedGuess={privateState?.myLockedGuess ?? null}
      lockedCount={lockedCount}
      eligibleCount={onda.eligibleGuesserCount}
      meta={meta}
      onLock={(value) => onSendGameAction("lock_guess", { value })}
    />
  );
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
  const myScore = roomState.playersById[mySessionId]?.score ?? 0;
  const myStatus = guessingStatusLabel(isSpectator, isClueGiver, isLocked);
  const guesserCount = Math.max(0, onda.playerIds.length - 1);
  const meta = (
    <GuessingMetaBar
      turnMs={clocks.turnMs}
      turnSecondsTotal={onda.turnSecondsTotal}
      lockedCount={lockedCount}
      eligibleCount={onda.eligibleGuesserCount}
    />
  );

  return (
    <div className="stack-md">
      <OndaMatchBar
        onda={onda}
        badge={guessingBadge(isSpectator, isClueGiver, isLocked)}
      />
      {clocks.graceMs !== null && onda.clueGiverSessionId && (
        <OndaGraceBanner playerName={clueGiverName} graceMs={clocks.graceMs} />
      )}
      <OndaGuessingSpotlightBody
        roomState={roomState}
        privateState={privateState}
        isSpectator={isSpectator}
        isClueGiver={isClueGiver}
        isLocked={isLocked}
        clueGiverName={clueGiverName}
        lockedCount={lockedCount}
        meta={meta}
        onSendGameAction={onSendGameAction}
      />
      <MyStatusLine
        status={myStatus.status}
        tone={myStatus.tone}
        detail={
          isLocked && typeof privateState?.myLockedGuess === "number"
            ? `Posición ${privateState.myLockedGuess}`
            : undefined
        }
        points={myScore}
      />
      {isSpectator && <OndaSpectatorBanner />}
      <CollapsiblePlayerList
        count={guesserCount}
        summary={`${lockedCount} de ${onda.eligibleGuesserCount} fijaron`}
        persistKey={`${roomState.roomCode}:la-onda:${roomState.roundNumber}`}
      >
        <OndaLockStatusList roomState={roomState} mySessionId={mySessionId} />
      </CollapsiblePlayerList>
    </div>
  );
}
