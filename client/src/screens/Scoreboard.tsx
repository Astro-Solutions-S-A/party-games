import { Card } from "../components/Card.tsx";
import type { PlayerSnapshot } from "../net/types.ts";
import { formatCount } from "../utils/pluralize.ts";

interface ScoreboardProps {
  players: PlayerSnapshot[];
  hostSessionId: string;
  mySessionId: string;
  awardedPoints?: Record<string, number>;
  title?: string;
}

function competitionRanks(sorted: PlayerSnapshot[]): number[] {
  const ranks: number[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    ranks.push(
      i > 0 && sorted[i].score === sorted[i - 1].score ? ranks[i - 1] : i + 1,
    );
  }
  return ranks;
}

export function Scoreboard({
  players,
  hostSessionId,
  mySessionId,
  awardedPoints,
  title = "Marcador",
}: ScoreboardProps) {
  const sorted = [...players].sort((a, b) =>
    b.score !== a.score ? b.score - a.score : a.joinOrder - b.joinOrder,
  );
  const ranks = competitionRanks(sorted);

  return (
    <Card aria-label={title}>
      <div className="card-header">
        <h3 className="card-title">{title}</h3>
        <span className="pill pill-muted">
          {formatCount(players.length, "jugador", "jugadores")}
        </span>
      </div>

      {sorted.length === 0 ? (
        <p className="muted-text">No hay jugadores en la sala.</p>
      ) : (
        <ol className="scoreboard-list">
          {sorted.map((player, index) => {
            const delta = awardedPoints?.[player.sessionId] ?? 0;
            const isMe = player.sessionId === mySessionId;
            const isHost = player.sessionId === hostSessionId;
            return (
              <li
                key={player.sessionId}
                className={`scoreboard-row${isMe ? " is-me" : ""}${
                  !player.connected ? " is-disconnected" : ""
                }`}
              >
                <span className="scoreboard-rank">#{ranks[index]}</span>
                <div className="scoreboard-player">
                  <span className="player-name">{player.name}</span>
                  <div className="badge-row">
                    {isMe && <span className="badge badge-primary">Tú</span>}
                    {isHost && (
                      <span className="badge badge-amber">Anfitrión</span>
                    )}
                    {!player.connected && (
                      <span className="badge badge-danger">Desconectado</span>
                    )}
                  </div>
                </div>
                <div className="scoreboard-points">
                  {delta > 0 && <span className="points-delta">+{delta}</span>}
                  <span className="points-total">{player.score} pts</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
