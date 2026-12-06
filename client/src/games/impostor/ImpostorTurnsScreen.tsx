import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import {
  PlayerList,
  type PlayerBadge,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { VoteTallyChips } from "../../components/VoteTallyChips.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
  VoteOutcomeSnapshot,
} from "../../net/types.ts";
import { ImpostorRoleCard } from "./ImpostorRoleCard.tsx";
import { pluralize } from "../../utils/pluralize.ts";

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

function TurnBannerCard({
  turnNumber,
  isMyTurn,
  currentPlayerName,
  onNextTurn,
}: {
  turnNumber: number;
  isMyTurn: boolean;
  currentPlayerName: string | undefined;
  onNextTurn: () => void;
}) {
  return (
    <Card
      className={`turn-banner${isMyTurn ? " is-my-turn" : ""}`}
      aria-live="polite"
    >
      <div className="turn-banner-top">
        <span className="section-eyebrow">Turno #{turnNumber}</span>
        <span className="pill pill-amber">En juego</span>
      </div>
      <div className="turn-player-name">
        {isMyTurn
          ? "¡Es tu turno!"
          : currentPlayerName
            ? `Turno de ${currentPlayerName}`
            : "Esperando jugador…"}
      </div>
      <p className="muted-text">
        {isMyTurn
          ? "Di tu pista en voz alta y presiona «Siguiente jugador» cuando termines."
          : "Escucha la pista con atención. Cuando quieran votar, presionen «Votar»."}
      </p>

      {isMyTurn && (
        <Button size="lg" block onClick={onNextTurn}>
          Siguiente jugador
        </Button>
      )}
    </Card>
  );
}

function TurnOrderCard({
  roomState,
  mySessionId,
  ejectedSet,
  voteRequestSet,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  ejectedSet: Set<string>;
  voteRequestSet: Set<string>;
}) {
  const { impostor, playersById } = roomState;
  const items: PlayerListItem[] = impostor.roundPlayerIds.map((id) => {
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

  return (
    <Card aria-label="Orden de turnos">
      <div className="card-header">
        <h3 className="card-title">Orden de turnos</h3>
      </div>
      <PlayerList items={items} />
    </Card>
  );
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

  return (
    <div className="stack-lg">
      <ImpostorRoleCard privateState={privateState} />
      <LastVoteOutcomeCard outcome={impostor.lastVoteOutcome} />

      {isEjected && (
        <Banner variant="warning">
          <span>
            Fuiste expulsado en esta ronda. Puedes seguir observando hasta que
            termine.
          </span>
        </Banner>
      )}

      <TurnBannerCard
        turnNumber={impostor.turnNumber}
        isMyTurn={isMyTurn}
        currentPlayerName={playersById[impostor.currentTurnSessionId]?.name}
        onNextTurn={onNextTurn}
      />

      {isActive && (
        <Card>
          <div className="card-header">
            <h3 className="card-title">¿Listos para votar?</h3>
            <span className="pill pill-primary">
              {impostor.voteRequestIds.length}/{impostor.voteRequestsNeeded}{" "}
              {pluralize(impostor.voteRequestsNeeded, "necesario", "necesarios")}
            </span>
          </div>
          <p className="muted-text">
            La votación comienza automáticamente cuando la mayoría de los
            jugadores conectados presione «Votar».
          </p>
          <Button
            variant={hasRequestedVote ? "warning" : "secondary"}
            size="lg"
            block
            onClick={() => onToggleVoteRequest(!hasRequestedVote)}
          >
            {hasRequestedVote
              ? `Listo para votar (${impostor.voteRequestIds.length}/${impostor.voteRequestsNeeded}) · Cancelar`
              : `Votar (${impostor.voteRequestIds.length}/${impostor.voteRequestsNeeded})`}
          </Button>
        </Card>
      )}

      <TurnOrderCard
        roomState={roomState}
        mySessionId={mySessionId}
        ejectedSet={ejectedSet}
        voteRequestSet={voteRequestSet}
      />
    </div>
  );
}
