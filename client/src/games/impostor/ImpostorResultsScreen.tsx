import type { CardVariant } from "../../components/Card.tsx";
import {
  MatchResults,
  MatchResultsFooter,
} from "../../components/MatchResults.tsx";
import type {
  ImpostorResultSnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";

interface ImpostorResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function winnerHeadingOf(winner: ImpostorResultSnapshot["winner"]): string {
  if (winner === "crew") return "¡Ganan los inocentes!";
  if (winner === "impostor_steal") return "¡El impostor robó la partida!";
  if (winner === "impostor") return "¡Gana el impostor!";
  return "Partida finalizada";
}

function winnerVariantOf(winner: ImpostorResultSnapshot["winner"]): CardVariant {
  if (winner === "crew") return "success";
  if (winner === "cancelled") return "info";
  return "impostor";
}

function ImpostorResultDetails({ result }: { result: ImpostorResultSnapshot }) {
  return (
    <div className="stack-sm">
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
    </div>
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
  const connectedCount = players.filter((p) => p.connected).length;

  return (
    <MatchResults
      eyebrow={`Resultados · Partida ${roomState.roundNumber}`}
      title={winnerHeadingOf(impostor.result.winner)}
      subtitle={impostor.result.reason || undefined}
      variant={winnerVariantOf(impostor.result.winner)}
      entries={impostor.result.entries}
      mySessionId={mySessionId}
      details={<ImpostorResultDetails result={impostor.result} />}
      footer={
        <MatchResultsFooter
          isHost={hostSessionId === mySessionId}
          connectedCount={connectedCount}
          minPlayers={3}
          waitingText="Esperando a que el anfitrión inicie una nueva partida o vuelva a la sala…"
          newMatchLabel="Nueva partida"
          minPlayersText="Se necesitan al menos 3 jugadores conectados para iniciar otra partida."
          onNewMatch={onNewRound}
          onOpenConfig={onOpenConfig}
          onReturnToLobby={onReturnToLobby}
        />
      }
    />
  );
}
