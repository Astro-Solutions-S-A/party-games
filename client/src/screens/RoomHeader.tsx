import { useState } from "react";
import { Button } from "../components/Button.tsx";
import type { PartyRoomSnapshot } from "../net/types.ts";

interface RoomHeaderProps {
  roomState: PartyRoomSnapshot;
  showScoreboard: boolean;
  onToggleScoreboard: () => void;
  onLeave: () => void;
}

export function RoomHeader({
  roomState,
  showScoreboard,
  onToggleScoreboard,
  onLeave,
}: RoomHeaderProps) {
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
    <div className="room-header">
      <div className="room-header-left">
        <div
          className="room-code-chip"
          aria-label={`Código de sala ${roomState.roomCode}`}
        >
          <span className="room-code-chip-label">SALA</span>
          <strong className="room-code-chip-value">{roomState.roomCode}</strong>
        </div>
        {roomState.roundNumber > 0 && roomState.phase !== "lobby" && (
          <span className="pill pill-muted room-round-pill">
            Ronda {roomState.roundNumber}
          </span>
        )}
      </div>

      <div className="room-header-actions">
        <Button
          variant="ghost"
          className="room-header-btn"
          onClick={onToggleScoreboard}
          aria-expanded={showScoreboard}
        >
          Puntajes
        </Button>
        <Button
          variant={confirmLeave ? "danger" : "ghost"}
          className="room-header-btn"
          onClick={handleLeaveClick}
          onBlur={() => setConfirmLeave(false)}
        >
          {confirmLeave ? "¿Salir?" : "Salir"}
        </Button>
      </div>
    </div>
  );
}
