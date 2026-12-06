import { useState } from "react";
import type { ConnectionStatus, PartyRoomSnapshot } from "../net/types.ts";
import { Scoreboard } from "./Scoreboard.tsx";

interface RoomHeaderProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  connectionStatus: ConnectionStatus;
  onLeave: () => void;
}

export function RoomHeader({
  roomState,
  mySessionId,
  connectionStatus,
  onLeave,
}: RoomHeaderProps) {
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const handleLeaveClick = () => {
    if (roomState.phase === "lobby" || confirmLeave) {
      setConfirmLeave(false);
      onLeave();
      return;
    }
    setConfirmLeave(true);
  };

  return (
    <>
      <header className="room-header">
        <div className="room-header-left">
          <div className="room-code-chip" aria-label={`Código de sala ${roomState.roomCode}`}>
            <span className="room-code-chip-label">SALA</span>
            <strong className="room-code-chip-value">{roomState.roomCode}</strong>
          </div>
          {roomState.roundNumber > 0 && roomState.phase !== "lobby" && (
            <span className="pill pill-muted">Ronda {roomState.roundNumber}</span>
          )}
        </div>

        <div className="room-header-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowScoreboard((prev) => !prev)}
            aria-expanded={showScoreboard}
          >
            Puntajes
          </button>
          <button
            type="button"
            className={`btn btn-sm ${confirmLeave ? "btn-danger" : "btn-ghost"}`}
            onClick={handleLeaveClick}
            onBlur={() => setConfirmLeave(false)}
          >
            {confirmLeave ? "¿Salir?" : "Salir"}
          </button>
        </div>
      </header>

      {connectionStatus === "reconnecting" && (
        <div className="banner banner-warning" role="status" aria-live="polite">
          <span className="spinner spinner-sm" aria-hidden="true" />
          <span>Conexión perdida. Reconectando con la sala…</span>
        </div>
      )}

      {showScoreboard && (
        <div className="scoreboard-drawer">
          <Scoreboard
            players={roomState.players}
            hostSessionId={roomState.hostSessionId}
            mySessionId={mySessionId}
            title="Puntajes de la sala"
          />
        </div>
      )}
    </>
  );
}
