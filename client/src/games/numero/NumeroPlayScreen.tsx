import { Card } from "../../components/Card.tsx";
import { CollapsiblePlayerList } from "../../components/CollapsiblePlayerList.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import { TurnSpotlight } from "../../components/TurnSpotlight.tsx";
import type {
  NumeroPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { NumeroGraceBanner } from "./NumeroGraceBanner.tsx";
import { NumeroGuessNotice } from "./NumeroGuessNotice.tsx";
import { NumeroLastChanceBanner } from "./NumeroLastChanceBanner.tsx";
import { NumeroNumbersCard } from "./NumeroNumbersCard.tsx";
import { NumeroObserverActions } from "./NumeroObserverActions.tsx";
import { NumeroSpectatorBanner } from "./NumeroSpectatorBanner.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";
import { NumeroTimer } from "./NumeroTimer.tsx";
import { NumeroTurnActions } from "./NumeroTurnActions.tsx";
import { NumeroTurnStartCard } from "./NumeroTurnStartCard.tsx";
import {
  activeGuessNotice,
  formatNumber,
  nameOf,
  type SendGameAction,
} from "./numeroText.ts";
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

function SuggestionsCard({ suggestions }: { suggestions: string[] }) {
  if (suggestions.length === 0) return null;
  return (
    <Card variant="subtle" aria-label="Preguntas sugeridas">
      <span className="section-eyebrow">Preguntas sugeridas</span>
      <ul className="numero-suggestions">
        {suggestions.map((text) => (
          <li key={text} className="numero-suggestion">
            {text}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function NumeroSpotlightHero({
  numberText,
  attempts,
}: {
  numberText: string;
  attempts: number;
}) {
  return (
    <div className="spotlight-numero-hero">
      <strong className="spotlight-hero-number" data-spotlight-number="">
        {numberText}
      </strong>
      <span className="badge badge-muted">
        {formatCount(attempts, "intento", "intentos")}
      </span>
    </div>
  );
}

function NumeroSpotlightSection({
  roomState,
  mySessionId,
  privateState,
  remainingMs,
  startsInMs,
  onSendGameAction,
}: NumeroPlayScreenProps & {
  remainingMs: number | null;
  startsInMs: number | null;
}) {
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

  const holderEntry = isMyTurn
    ? undefined
    : privateState?.numbers?.find((entry) => entry.sessionId === turnId);
  const numberText =
    isMyTurn || holderEntry === undefined
      ? "?"
      : formatNumber(holderEntry.number);

  return (
    <TurnSpotlight
      eyebrow={`Turno #${numero.turnNumber}`}
      title={isMyTurn ? "¡Es tu turno!" : `Turno de ${holderName}`}
      badge={isMyTurn ? "Tu turno" : "En turno"}
      badgeTone="amber"
      isMyTurn={isMyTurn}
      ariaLabel={isMyTurn ? "Tu turno" : `Turno de ${holderName}`}
      hero={
        <NumeroSpotlightHero
          numberText={numberText}
          attempts={numero.attempts[turnId] ?? 0}
        />
      }
      meta={
        remainingMs !== null ? (
          <NumeroTimer
            remainingMs={remainingMs}
            totalSeconds={numero.turnSecondsTotal}
            compact
          />
        ) : undefined
      }
      actions={
        isMyTurn ? (
          <NumeroTurnActions
            key={numero.turnNumber}
            numero={numero}
            onSendGameAction={onSendGameAction}
          />
        ) : (
          <NumeroObserverActions
            numero={numero}
            mySessionId={mySessionId}
            isParticipant={isParticipant}
            turnPlayerName={holderName}
            onSendGameAction={onSendGameAction}
          />
        )
      }
    />
  );
}

function myNumeroStatus(
  isParticipant: boolean,
  isRetired: boolean,
  myAttempts: number,
): { status: string; tone: "primary" | "success" | "amber"; detail: string } {
  if (!isParticipant) {
    return { status: "Espectador", tone: "primary", detail: "Solo observas" };
  }
  return {
    status: isRetired ? "Adivinaste" : "En juego",
    tone: isRetired ? "success" : "amber",
    detail: formatCount(myAttempts, "intento", "intentos"),
  };
}

export function NumeroPlayScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: NumeroPlayScreenProps) {
  const { numero } = roomState;
  const clocks = useTurnClocks(numero);
  const notice = activeGuessNotice(numero.lastGuess, clocks.serverNow);
  const turnId = numero.currentTurnSessionId;
  const isParticipant = numero.playerIds.includes(mySessionId);
  const isMyTurn = isParticipant && turnId === mySessionId;
  const myStatus = myNumeroStatus(
    isParticipant,
    isParticipant && numero.retiredIds.includes(mySessionId),
    numero.attempts[mySessionId] ?? 0,
  );
  const myScore = roomState.playersById[mySessionId]?.score ?? 0;
  const resolveName = (id: string) => nameOf(roomState, id);
  const showSuggestions =
    isMyTurn && !numero.asked && clocks.startsInMs === null;

  return (
    <div className="stack-md">
      <NumeroThemeBar
        numero={numero}
        extra={`Ronda ${numero.currentRound}/${numero.config.maxRounds}`}
      />
      {notice && (
        <NumeroGuessNotice
          guess={notice}
          config={numero.config}
          mySessionId={mySessionId}
        />
      )}
      {numero.lastChanceTurn && turnId !== "" && (
        <NumeroLastChanceBanner
          isMyTurn={isMyTurn}
          playerName={resolveName(turnId)}
        />
      )}
      {clocks.graceMs !== null && turnId !== "" && !isMyTurn && (
        <NumeroGraceBanner
          playerName={resolveName(turnId)}
          graceMs={clocks.graceMs}
        />
      )}
      <NumeroSpotlightSection
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={privateState}
        remainingMs={clocks.turnMs}
        startsInMs={clocks.startsInMs}
        onSendGameAction={onSendGameAction}
      />
      <MyStatusLine
        status={myStatus.status}
        tone={myStatus.tone}
        detail={myStatus.detail}
        points={isParticipant ? myScore : undefined}
      />
      {showSuggestions && (
        <SuggestionsCard suggestions={privateState?.suggestions ?? []} />
      )}
      {!isParticipant && <NumeroSpectatorBanner />}
      <CollapsiblePlayerList
        count={numero.playerIds.length}
        summary={isParticipant ? "Tú no ves el tuyo" : "Espectador"}
        persistKey={`${roomState.roomCode}:el-numero:${roomState.roundNumber}`}
      >
        <NumeroNumbersCard
          numero={numero}
          mySessionId={mySessionId}
          privateState={privateState}
          nameOf={resolveName}
        />
      </CollapsiblePlayerList>
    </div>
  );
}
