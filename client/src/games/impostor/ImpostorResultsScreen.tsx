import type { PartyRoomSnapshot } from "../../net/types.ts";
import { Scoreboard } from "../../screens/Scoreboard.tsx";

interface ImpostorResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

export function ImpostorResultsScreen({
  roomState,
  mySessionId,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: ImpostorResultsScreenProps) {
  const { impostor, hostSessionId, players } = roomState;
  const { result } = impostor;
  const isHost = hostSessionId === mySessionId;
  const connectedCount = players.filter((p) => p.connected).length;

  const winnerHeading =
    result.winner === "crew"
      ? "¡Ganan los inocentes!"
      : result.winner === "impostor_steal"
        ? "¡El impostor robó la ronda!"
        : result.winner === "impostor"
          ? "¡Gana el impostor!"
          : "Ronda finalizada";

  const bannerModifier =
    result.winner === "crew"
      ? "card-alert-success"
      : result.winner === "cancelled"
        ? "card-alert-info"
        : "card-alert-impostor";

  return (
    <div className="stack-lg">
      <section className={`card ${bannerModifier}`}>
        <span className="section-eyebrow">
          Resultado · Ronda {roomState.roundNumber}
        </span>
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
      </section>

      <Scoreboard
        players={players}
        hostSessionId={hostSessionId}
        mySessionId={mySessionId}
        awardedPoints={result.awardedPoints}
        title="Puntos de la ronda y marcador"
      />

      <section className="action-footer">
        {isHost ? (
          <div className="stack-sm">
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={connectedCount < 3}
              onClick={onNewRound}
            >
              Nueva ronda
            </button>
            {connectedCount < 3 && (
              <p className="muted-text text-center">
                Se necesitan al menos 3 jugadores conectados para iniciar otra
                ronda.
              </p>
            )}
            <div className="button-row-2">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onOpenConfig}
              >
                Configuración
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onReturnToLobby}
              >
                Volver a la sala
              </button>
            </div>
          </div>
        ) : (
          <div className="card card-subtle text-center">
            <p className="muted-text">
              Esperando a que el anfitrión inicie una nueva ronda o vuelva a la
              sala…
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
