import {
  MatchResults,
  MatchResultsFooter,
} from "../../components/MatchResults.tsx";
import type {
  NumeroResultEntrySnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { endReasonText, formatNumber, minPlayersOf } from "./numeroText.ts";
import { NumeroPointsBreakdown } from "./NumeroPointsBreakdown.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";

interface NumeroResultsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function NumeroDetailRow({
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
      </div>
      <NumeroPointsBreakdown entry={entry} />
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
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);
  const entries = numero.results.map((entry) => ({
    sessionId: entry.sessionId,
    name: entry.name,
    matchPoints: entry.matchPoints,
    totalPoints: entry.score,
    rank: entry.rank,
  }));

  return (
    <div className="stack-md">
      <NumeroThemeBar numero={numero} />
      <MatchResults
        eyebrow="Resultados"
        title="Fin de la partida"
        subtitle={endReasonText(numero.endReason)}
        entries={entries}
        mySessionId={mySessionId}
        details={
          <ol className="numero-result-list">
            {numero.results.map((entry) => (
              <NumeroDetailRow
                key={entry.sessionId}
                entry={entry}
                isMe={entry.sessionId === mySessionId}
              />
            ))}
          </ol>
        }
        footer={
          <MatchResultsFooter
            isHost={roomState.hostSessionId === mySessionId}
            connectedCount={connectedCount}
            minPlayers={minPlayers}
            waitingText="Esperando a que el anfitrión inicie otra partida o vuelva a la sala…"
            newMatchLabel="Nueva partida"
            minPlayersText={`Se necesitan al menos ${minPlayers} jugadores conectados.`}
            onNewMatch={onNewRound}
            onOpenConfig={onOpenConfig}
            onReturnToLobby={onReturnToLobby}
          />
        }
      />
    </div>
  );
}
