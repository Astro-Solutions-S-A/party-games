import { Card } from "../../components/Card.tsx";
import {
  MatchResults,
  MatchResultsFooter,
} from "../../components/MatchResults.tsx";
import { SpectrumEndpoints } from "../../components/SpectrumSlider.tsx";
import type {
  OndaBestGuessSnapshot,
  OndaPrivateState,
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
  const isSpectator = isOndaSpectator(onda, mySessionId, privateState);
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);

  return (
    <div className="stack-md">
      <OndaMatchBar onda={onda} badge="Resultados" />
      {isSpectator && <OndaSpectatorBanner />}

      <MatchResults
        eyebrow="Resultados"
        title="Fin de la partida"
        subtitle={endReasonText(result.reason)}
        entries={result.entries}
        mySessionId={mySessionId}
        details={<BestGuessCard best={result.bestGuess} />}
        footer={
          <MatchResultsFooter
            isHost={roomState.hostSessionId === mySessionId}
            connectedCount={connectedCount}
            minPlayers={minPlayers}
            waitingText="Esperando a que el anfitrión inicie otra partida o vuelva a la sala…"
            newMatchLabel="Nueva partida"
            minPlayersText={`Se necesitan al menos ${formatCount(minPlayers, "jugador", "jugadores")} conectados.`}
            returnLabel="Volver a la sala de espera"
            onNewMatch={onNewRound}
            onOpenConfig={onOpenConfig}
            onReturnToLobby={onReturnToLobby}
          />
        }
      />
    </div>
  );
}
