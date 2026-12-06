import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { CollapsiblePlayerList } from "../../components/CollapsiblePlayerList.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import {
  PlayerList,
  type BadgeTone,
  type PlayerBadge,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { TurnSpotlight } from "../../components/TurnSpotlight.tsx";
import { VoteTallyChips } from "../../components/VoteTallyChips.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
  VoteOutcomeSnapshot,
} from "../../net/types.ts";
import { ImpostorRoleCard } from "./ImpostorRoleCard.tsx";

interface ImpostorTurnsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onNextTurn: () => void;
  onToggleVoteRequest: (wantVote: boolean) => void;
}

function LastVoteOutcomeCard({ outcome }: { outcome: VoteOutcomeSnapshot }) {
  if (
    outcome.outcomeType !== "ejected" &&
    outcome.outcomeType !== "tie_no_ejection"
  ) {
    return null;
  }

  const isEjected = outcome.outcomeType === "ejected";
  return (
    <Card variant={isEjected ? "warning" : "info"} role="status">
      <div className="stack-xs">
        {isEjected ? (
          <>
            <strong>
              {outcome.ejectedName} fue expulsado y NO era el impostor.
            </strong>
            <span className="muted-text">
              El impostor sigue oculto entre ustedes. Continúan los turnos.
            </span>
          </>
        ) : (
          <>
            <strong>Segundo empate: nadie fue expulsado.</strong>
            <span className="muted-text">
              La partida continúa con los mismos jugadores.
            </span>
          </>
        )}
        <VoteTallyChips tallies={outcome.tallies} />
      </div>
    </Card>
  );
}

function buildTurnOrderItems(
  roomState: PartyRoomSnapshot,
  mySessionId: string,
  ejectedSet: Set<string>,
  voteRequestSet: Set<string>,
): PlayerListItem[] {
  const { impostor, playersById } = roomState;
  return impostor.roundPlayerIds.map((id) => {
    const player = playersById[id];
    const isCurrent = id === impostor.currentTurnSessionId;
    const playerEjected = ejectedSet.has(id);
    const playerWantsVote = voteRequestSet.has(id);
    const isConnected = player?.connected ?? false;
    const badges: PlayerBadge[] = [];

    if (id === mySessionId) badges.push({ label: "Tú", tone: "primary" });
    if (isCurrent) badges.push({ label: "En turno", tone: "amber" });
    if (playerWantsVote && !playerEjected) {
      badges.push({ label: "Quiere votar", tone: "success" });
    }
    if (playerEjected) badges.push({ label: "Expulsado", tone: "danger" });
    if (!isConnected && !playerEjected) {
      badges.push({ label: "Desconectado", tone: "muted" });
    }

    return {
      id,
      name: player?.name ?? "Jugador",
      statusDot: playerEjected
        ? "ejected"
        : isConnected
          ? "online"
          : "offline",
      isCurrentTurn: isCurrent,
      isEjected: playerEjected,
      isDisconnected: !isConnected,
      badges,
    };
  });
}

function myImpostorStatus(
  isParticipant: boolean,
  isEjected: boolean,
  hasRequestedVote: boolean,
): { status: string; tone: BadgeTone } {
  if (!isParticipant) return { status: "Espectador", tone: "muted" };
  if (isEjected) return { status: "Expulsado", tone: "danger" };
  if (hasRequestedVote) return { status: "Listo para votar", tone: "success" };
  return { status: "En juego", tone: "primary" };
}

function ImpostorTurnActions({
  isActive,
  isMyTurn,
  isEjected,
  hasRequestedVote,
  voteProgress,
  onNextTurn,
  onToggleVoteRequest,
}: {
  isActive: boolean;
  isMyTurn: boolean;
  isEjected: boolean;
  hasRequestedVote: boolean;
  voteProgress: string;
  onNextTurn: () => void;
  onToggleVoteRequest: (wantVote: boolean) => void;
}) {
  if (isActive) {
    return (
      <div className="stack-sm">
        {isMyTurn && (
          <Button size="lg" block onClick={onNextTurn}>
            Siguiente jugador
          </Button>
        )}
        <Button
          variant={hasRequestedVote ? "warning" : "secondary"}
          size={isMyTurn ? "md" : "lg"}
          block
          onClick={() => onToggleVoteRequest(!hasRequestedVote)}
        >
          {hasRequestedVote
            ? `Listo para votar (${voteProgress}) · Cancelar`
            : `Votar (${voteProgress})`}
        </Button>
      </div>
    );
  }
  if (isEjected) {
    return (
      <Banner variant="warning">
        <span>
          Fuiste expulsado en esta ronda. Puedes seguir observando hasta que
          termine.
        </span>
      </Banner>
    );
  }
  return null;
}

export function ImpostorTurnsScreen({
  roomState,
  mySessionId,
  privateState,
  onNextTurn,
  onToggleVoteRequest,
}: ImpostorTurnsScreenProps) {
  const { impostor, playersById } = roomState;
  const ejectedSet = new Set(impostor.ejectedPlayerIds);
  const voteRequestSet = new Set(impostor.voteRequestIds);
  const isParticipant = impostor.roundPlayerIds.includes(mySessionId);
  const isEjected = ejectedSet.has(mySessionId);
  const isActive = isParticipant && !isEjected;
  const isMyTurn = isActive && impostor.currentTurnSessionId === mySessionId;
  const hasRequestedVote = voteRequestSet.has(mySessionId);
  const currentName = playersById[impostor.currentTurnSessionId]?.name;
  const voteProgress = `${impostor.voteRequestIds.length}/${impostor.voteRequestsNeeded}`;
  const myStatus = myImpostorStatus(isParticipant, isEjected, hasRequestedVote);
  const myScore = playersById[mySessionId]?.score ?? 0;

  return (
    <div className="stack-md">
      <ImpostorRoleCard privateState={privateState} />
      <LastVoteOutcomeCard outcome={impostor.lastVoteOutcome} />

      <TurnSpotlight
        eyebrow={`Turno #${impostor.turnNumber}`}
        title={
          isMyTurn
            ? "¡Es tu turno!"
            : currentName
              ? `Turno de ${currentName}`
              : "Esperando jugador…"
        }
        badge={isMyTurn ? "Tu turno" : "En juego"}
        badgeTone="amber"
        isMyTurn={isMyTurn}
        meta={
          <p className="field-helper">
            {isMyTurn
              ? "Di tu pista en voz alta y presiona «Siguiente jugador»."
              : "Escucha la pista. Presionen «Votar» cuando estén listos."}
          </p>
        }
        actions={
          <ImpostorTurnActions
            isActive={isActive}
            isMyTurn={isMyTurn}
            isEjected={isEjected}
            hasRequestedVote={hasRequestedVote}
            voteProgress={voteProgress}
            onNextTurn={onNextTurn}
            onToggleVoteRequest={onToggleVoteRequest}
          />
        }
      />

      <MyStatusLine
        status={myStatus.status}
        tone={myStatus.tone}
        detail={isActive ? `Votos: ${voteProgress}` : undefined}
        points={myScore}
      />

      <CollapsiblePlayerList
        count={impostor.roundPlayerIds.length}
        persistKey={`${roomState.roomCode}:impostor:${roomState.roundNumber}`}
      >
        <PlayerList
          items={buildTurnOrderItems(
            roomState,
            mySessionId,
            ejectedSet,
            voteRequestSet,
          )}
        />
      </CollapsiblePlayerList>
    </div>
  );
}
