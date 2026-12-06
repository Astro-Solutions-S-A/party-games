import { Card } from "../components/Card.tsx";
import type { PartyRoomSnapshot } from "../net/types.ts";
import { Scoreboard } from "./Scoreboard.tsx";

interface ConfigWaitingScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}

/**
 * Shown to non-host players while the host configures the next match: displays
 * the waiting status and the shared room scoreboard.
 */
export function ConfigWaitingScreen({
  roomState,
  mySessionId,
}: ConfigWaitingScreenProps) {
  const selectedGame = roomState.games.find(
    (game) => game.id === roomState.selectedGameId,
  );
  const hostName = roomState.playersById[roomState.hostSessionId]?.name;

  return (
    <div className="stack-lg">
      <Card variant="info" role="status">
        <div className="config-waiting-row">
          <span className="spinner spinner-sm" aria-hidden="true" />
          <div className="stack-xs">
            {selectedGame && (
              <span className="section-eyebrow">{selectedGame.name}</span>
            )}
            <h2 className="card-title">El anfitrión está configurando…</h2>
          </div>
        </div>
        <p className="muted-text">
          {hostName
            ? `${hostName} está ajustando las reglas de la partida. El juego comenzará automáticamente.`
            : "El juego comenzará automáticamente cuando el anfitrión termine."}
        </p>
      </Card>

      <Scoreboard
        players={roomState.players}
        hostSessionId={roomState.hostSessionId}
        mySessionId={mySessionId}
        title="Puntajes de la sala"
      />
    </div>
  );
}
