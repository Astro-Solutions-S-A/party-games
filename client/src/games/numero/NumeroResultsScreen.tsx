import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import type {
  NumeroResultEntrySnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import {
  endReasonText,
  formatNumber,
  minPlayersOf,
} from "./numeroText.ts";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";

interface NumeroResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function ResultRow({
  entry,
  isMe,
}: {
  entry: NumeroResultEntrySnapshot;
  isMe: boolean;
}) {
  return (
    <li className={`numero-result-row${isMe ? " is-me" : ""}`}>
      <div className="numero-result-head">
        <span className="player-name">{entry.name}</span>
        <strong className="numero-big-number">{formatNumber(entry.number)}</strong>
      </div>
      <div className="badge-row">
        {isMe && <span className="badge badge-primary">Tú</span>}
        <span className={`badge ${entry.guessed ? "badge-success" : "badge-muted"}`}>
          {entry.guessed ? "Adivinó" : "No adivinó"}
        </span>
        <span className="badge badge-muted">
          {formatCount(entry.attempts, "intento", "intentos")}
        </span>
        <span className="badge badge-amber">
          {entry.score > 0 ? "+" : ""}
          {entry.score} pts
        </span>
      </div>
      <span className="field-helper">Número asignado por {entry.assignerName}</span>
    </li>
  );
}

export function NumeroResultsScreen({
  roomState,
  mySessionId,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: NumeroResultsScreenProps) {
  const { numero } = roomState;
  const isHost = roomState.hostSessionId === mySessionId;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);

  return (
    <div className="stack-lg">
      <NumeroThemeBar numero={numero} />
      <Card>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Resultados</span>
            <h2 className="card-title">Fin de la partida</h2>
          </div>
        </div>
        <p className="muted-text">{endReasonText(numero.endReason)}</p>
        <ol className="numero-result-list">
          {numero.results.map((entry) => (
            <ResultRow
              key={entry.sessionId}
              entry={entry}
              isMe={entry.sessionId === mySessionId}
            />
          ))}
        </ol>
      </Card>
      <HostActionFooter
        isHost={isHost}
        waitingText="Esperando a que el anfitrión inicie otra partida o vuelva a la sala…"
      >
        <Button size="lg" block disabled={connectedCount < minPlayers} onClick={onNewRound}>
          Nueva partida
        </Button>
        {connectedCount < minPlayers && (
          <p className="muted-text text-center">
            Se necesitan al menos {minPlayers} jugadores conectados.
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
    </div>
  );
}
