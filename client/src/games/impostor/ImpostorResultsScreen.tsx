import { Button } from "../../components/Button.tsx";
import { Card, type CardVariant } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import type {
  ImpostorResultSnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { Scoreboard } from "../../screens/Scoreboard.tsx";

interface ImpostorResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function ResultsSummaryCard({
  roundNumber,
  result,
}: {
  roundNumber: number;
  result: ImpostorResultSnapshot;
}) {
  const winnerHeading =
    result.winner === "crew"
      ? "¡Ganan los inocentes!"
      : result.winner === "impostor_steal"
        ? "¡El impostor robó la ronda!"
        : result.winner === "impostor"
          ? "¡Gana el impostor!"
          : "Ronda finalizada";

  const cardVariant: CardVariant =
    result.winner === "crew"
      ? "success"
      : result.winner === "cancelled"
        ? "info"
        : "impostor";

  return (
    <Card variant={cardVariant}>
      <span className="section-eyebrow">Resultado · Ronda {roundNumber}</span>
      <h2 className="reveal-title">{winnerHeading}</h2>
      {result.reason && <p className="result-reason">{result.reason}</p>}

      <div className="reveal-grid">
        <div className="reveal-stat">
          <span className="reveal-stat-label">El impostor era</span>
          <strong className="reveal-stat-value">
            {result.impostorName || "—"}
          </strong>
        </div>
        <div className="reveal-stat">
          <span className="reveal-stat-label">El secreto era</span>
          <strong className="reveal-stat-value">{result.secret || "—"}</strong>
        </div>
      </div>

      {result.impostorGuess && (
        <div className="guess-summary">
          <span className="reveal-stat-label">Intento final del impostor</span>
          <div className="guess-summary-row">
            <strong>«{result.impostorGuess}»</strong>
            <span
              className={`badge ${
                result.impostorGuessCorrect ? "badge-success" : "badge-danger"
              }`}
            >
              {result.impostorGuessCorrect ? "Correcto" : "Incorrecto"}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}

function ResultsActionsFooter({
  isHost,
  connectedCount,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: {
  isHost: boolean;
  connectedCount: number;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}) {
  return (
    <HostActionFooter
      isHost={isHost}
      waitingText="Esperando a que el anfitrión inicie una nueva ronda o vuelva a la sala…"
    >
      <Button
        size="lg"
        block
        disabled={connectedCount < 3}
        onClick={onNewRound}
      >
        Nueva ronda
      </Button>
      {connectedCount < 3 && (
        <p className="muted-text text-center">
          Se necesitan al menos 3 jugadores conectados para iniciar otra ronda.
        </p>
      )}
      <div className="button-row-2">
        <Button variant="secondary" onClick={onOpenConfig}>
          Configuración
        </Button>
        <Button variant="ghost" onClick={onReturnToLobby}>
          Volver a la sala
        </Button>
      </div>
    </HostActionFooter>
  );
}

export function ImpostorResultsScreen({
  roomState,
  mySessionId,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: ImpostorResultsScreenProps) {
  const { impostor, hostSessionId, players } = roomState;
  const isHost = hostSessionId === mySessionId;
  const connectedCount = players.filter((p) => p.connected).length;

  return (
    <div className="stack-lg">
      <ResultsSummaryCard
        roundNumber={roomState.roundNumber}
        result={impostor.result}
      />

      <Scoreboard
        players={players}
        hostSessionId={hostSessionId}
        mySessionId={mySessionId}
        awardedPoints={impostor.result.awardedPoints}
        title="Puntos de la ronda y marcador"
      />

      <ResultsActionsFooter
        isHost={isHost}
        connectedCount={connectedCount}
        onNewRound={onNewRound}
        onOpenConfig={onOpenConfig}
        onReturnToLobby={onReturnToLobby}
      />
    </div>
  );
}
