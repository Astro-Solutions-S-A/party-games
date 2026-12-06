import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import { SpectrumEndpoints } from "../../components/SpectrumSlider.tsx";
import type {
  OndaBestGuessSnapshot,
  OndaPrivateState,
  OndaResultEntrySnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { clampPercent } from "../../utils/spectrum.ts";
import { endReasonText, isOndaSpectator, minPlayersOf } from "./ondaText.ts";
import { OndaMatchBar, OndaSpectatorBanner } from "./OndaSharedCards.tsx";

interface OndaResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function BestGuessCard({ best }: { best: OndaBestGuessSnapshot }) {
  return (
    <Card variant={best.hasBest ? "success" : "subtle"}>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">Destacado</span>
          <h3 className="card-title">Mejor acierto de la partida</h3>
        </div>
        {best.hasBest && (
          <span className="badge badge-success">
            +{formatCount(best.points, "punto", "puntos")}
          </span>
        )}
      </div>

      {best.hasBest ? (
        <div className="stack-sm">
          <div className="onda-best-meta">
            <strong>{best.playerName}</strong>
            <span className="badge badge-muted">
              {best.distance === 0
                ? "¡Exacto!"
                : `Diferencia: ±${best.distance}`}
            </span>
          </div>
          <SpectrumEndpoints
            leftLabel={best.spectrumLeft}
            rightLabel={best.spectrumRight}
          />
          <div className="onda-mini-track" aria-hidden="true">
            <span
              className="onda-mini-target"
              style={{ left: `${clampPercent(best.target)}%` }}
            />
            <span
              className="onda-mini-guess onda-mini-guess-best"
              style={{ left: `${clampPercent(best.guess)}%` }}
            />
          </div>
          <p className="field-helper">
            Objetivo: <strong>{best.target}</strong> · Respuesta:{" "}
            <strong>{best.guess}</strong>
          </p>
        </div>
      ) : (
        <p className="muted-text">
          No hubo respuestas fijadas durante esta partida.
        </p>
      )}
    </Card>
  );
}

function StandingsRow({
  entry,
  rank,
  isMe,
}: {
  entry: OndaResultEntrySnapshot;
  rank: number;
  isMe: boolean;
}) {
  return (
    <li className={`scoreboard-row${isMe ? " is-me" : ""}`}>
      <span className="scoreboard-rank">#{rank}</span>
      <div className="scoreboard-player">
        <span className="player-name">{entry.name}</span>
        <div className="badge-row">
          {isMe && <span className="badge badge-primary">Tú</span>}
          <span className="badge badge-muted">
            +{formatCount(entry.matchPoints, "punto", "puntos")} en partida
          </span>
        </div>
      </div>
      <div className="scoreboard-points">
        <span className="points-total">
          {formatCount(entry.totalPoints, "punto", "puntos")}
        </span>
      </div>
    </li>
  );
}

export function OndaResultsScreen({
  roomState,
  mySessionId,
  privateState,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: OndaResultsScreenProps) {
  const { onda } = roomState;
  const { result } = onda;
  const isHost = roomState.hostSessionId === mySessionId;
  const isSpectator = isOndaSpectator(onda, mySessionId, privateState);
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);

  return (
    <div className="stack-lg">
      <OndaMatchBar onda={onda} badge="Resultados" />

      {isSpectator && <OndaSpectatorBanner />}

      <BestGuessCard best={result.bestGuess} />

      <Card>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Resultados</span>
            <h2 className="card-title">Fin de la partida</h2>
          </div>
          <span className="pill pill-muted">
            {formatCount(result.entries.length, "jugador", "jugadores")}
          </span>
        </div>
        <p className="muted-text">{endReasonText(result.reason)}</p>
        <ol className="scoreboard-list">
          {result.entries.map((entry, idx) => (
            <StandingsRow
              key={entry.sessionId}
              entry={entry}
              rank={idx + 1}
              isMe={entry.sessionId === mySessionId}
            />
          ))}
        </ol>
      </Card>

      <HostActionFooter
        isHost={isHost}
        waitingText="Esperando a que el anfitrión inicie otra partida o vuelva a la sala…"
      >
        <Button
          size="lg"
          block
          disabled={connectedCount < minPlayers}
          onClick={onNewRound}
        >
          Nueva partida
        </Button>
        {connectedCount < minPlayers && (
          <p className="muted-text text-center">
            Se necesitan al menos{" "}
            {formatCount(minPlayers, "jugador", "jugadores")} conectados.
          </p>
        )}
        <div className="button-row-2">
          <Button variant="secondary" onClick={onOpenConfig}>
            Configuración
          </Button>
          <Button variant="ghost" onClick={onReturnToLobby}>
            Volver a la sala de espera
          </Button>
        </div>
      </HostActionFooter>
    </div>
  );
}
