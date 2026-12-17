import { useState } from "react";
import { Button } from "../components/Button.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import { Card } from "../components/Card.tsx";
import { HostActionFooter } from "../components/HostActionFooter.tsx";
import {
  PlayerList,
  type PlayerBadge,
  type PlayerListItem,
} from "../components/PlayerList.tsx";
import type { GameCatalogSnapshot, PartyRoomSnapshot } from "../net/types.ts";
import { formatCount, pluralize } from "../utils/pluralize.ts";

interface LobbyScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onSelectGame: (gameId: string) => void;
  onStartGame: () => void;
  onResetScores: () => void;
}

function RoomCodeCard({ roomCode }: { roomCode: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card className="room-code-hero" aria-label="Código de sala">
      <span className="section-eyebrow">Código de sala</span>
      <div className="room-code-big">{roomCode}</div>
      <p className="muted-text text-center">
        Comparte este código para que los demás entren desde su celular.
      </p>
      <Button variant="secondary" size="sm" onClick={handleCopyCode}>
        {copied ? "¡Código copiado!" : "Copiar código"}
      </Button>
    </Card>
  );
}

function GameCatalogCard({
  games,
  selectedGameId,
  isHost,
  onSelectGame,
}: {
  games: GameCatalogSnapshot[];
  selectedGameId: string;
  isHost: boolean;
  onSelectGame: (gameId: string) => void;
}) {
  return (
    <Card aria-label="Selección de juego">
      <div className="card-header">
        <h2 className="card-title">Elige un juego</h2>
        {!isHost && <span className="pill pill-muted">Elige el anfitrión</span>}
      </div>

      <div className="game-list">
        {games.map((game) => {
          const isSelected = selectedGameId === game.id;
          const isDisabled = !game.enabled;

          return (
            <button
              key={game.id}
              type="button"
              className={`game-card${isSelected ? " is-selected" : ""}${
                isDisabled ? " is-disabled" : ""
              }`}
              disabled={isDisabled || !isHost}
              onClick={() => {
                if (isHost && game.enabled) onSelectGame(game.id);
              }}
              aria-pressed={isSelected}
            >
              <div className="game-card-top">
                <strong className="game-card-name">{game.name}</strong>
                {game.badge ? (
                  <span className="badge badge-muted">{game.badge}</span>
                ) : isSelected ? (
                  <span className="badge badge-success">Seleccionado</span>
                ) : null}
              </div>
              <p className="game-card-desc">{game.description}</p>
              {game.enabled && (
                <span className="game-card-meta">
                  Mínimo {formatCount(game.minPlayers, "jugador", "jugadores")}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

function ResetScoresControl({
  disabled,
  onConfirm,
}: {
  disabled: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        Reiniciar puntajes
      </Button>
      {open && (
        <ConfirmDialog
          title="¿Reiniciar puntajes?"
          body="Todos los jugadores de la sala volverán a 0 puntos. No se puede deshacer."
          confirmLabel="Reiniciar"
          onCancel={() => setOpen(false)}
          onConfirm={() => {
            setOpen(false);
            onConfirm();
          }}
        />
      )}
    </>
  );
}

function LobbyFooter({
  isHost,
  canStart,
  minPlayers,
  missingPlayers,
  onStartGame,
}: {
  isHost: boolean;
  canStart: boolean;
  minPlayers: number;
  missingPlayers: number;
  onStartGame: () => void;
}) {
  return (
    <HostActionFooter
      isHost={isHost}
      waitingText="Esperando a que el anfitrión inicie la partida…"
    >
      <Button size="lg" block disabled={!canStart} onClick={onStartGame}>
        Empezar partida
      </Button>
      {missingPlayers > 0 && (
        <p className="muted-text text-center">
          Se necesitan al menos {formatCount(minPlayers, "jugador", "jugadores")}{" "}
          conectados ({pluralize(missingPlayers, "falta", "faltan")}{" "}
          {formatCount(missingPlayers, "jugador", "jugadores")}).
        </p>
      )}
    </HostActionFooter>
  );
}

export function LobbyScreen({
  roomState,
  mySessionId,
  onSelectGame,
  onStartGame,
  onResetScores,
}: LobbyScreenProps) {
  const isHost = roomState.hostSessionId === mySessionId;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const selectedGame =
    roomState.games.find((game) => game.id === roomState.selectedGameId) ??
    roomState.games[0];
  const minPlayers = selectedGame?.minPlayers ?? 3;
  const missingPlayers = Math.max(0, minPlayers - connectedCount);
  const canStart =
    isHost && Boolean(selectedGame?.enabled) && connectedCount >= minPlayers;
  const hasAnyScore = roomState.players.some((player) => player.score > 0);

  const playerItems: PlayerListItem[] = roomState.players.map((player) => {
    const badges: PlayerBadge[] = [];
    if (hasAnyScore) {
      badges.push({ label: `${player.score} pts`, tone: "muted" });
    }
    if (player.sessionId === mySessionId) {
      badges.push({ label: "Tú", tone: "primary" });
    }
    if (player.sessionId === roomState.hostSessionId) {
      badges.push({ label: "Anfitrión", tone: "amber" });
    }
    if (!player.connected) {
      badges.push({ label: "Desconectado", tone: "danger" });
    }
    return {
      id: player.sessionId,
      name: player.name,
      statusDot: player.connected ? "online" : "offline",
      isMe: player.sessionId === mySessionId,
      isDisconnected: !player.connected,
      badges,
    };
  });

  return (
    <div className="stack-lg">
      <RoomCodeCard roomCode={roomState.roomCode} />

      <Card aria-label="Lista de jugadores">
        <div className="card-header">
          <h2 className="card-title">Jugadores</h2>
          <span className="pill pill-primary">
            {formatCount(connectedCount, "conectado", "conectados")}
          </span>
        </div>
        <PlayerList items={playerItems} />
        {isHost && (
          <ResetScoresControl disabled={roomState.players.every((p) => p.score === 0)} onConfirm={onResetScores} />
        )}
      </Card>

      <GameCatalogCard
        games={roomState.games}
        selectedGameId={roomState.selectedGameId}
        isHost={isHost}
        onSelectGame={onSelectGame}
      />

      <LobbyFooter
        isHost={isHost}
        canStart={canStart}
        minPlayers={minPlayers}
        missingPlayers={missingPlayers}
        onStartGame={onStartGame}
      />
    </div>
  );
}
