import { useState } from "react";
import type { PartyRoomSnapshot } from "../net/types.ts";

interface LobbyScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onSelectGame: (gameId: string) => void;
  onStartGame: () => void;
}

export function LobbyScreen({
  roomState,
  mySessionId,
  onSelectGame,
  onStartGame,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);

  const isHost = roomState.hostSessionId === mySessionId;
  const connectedPlayers = roomState.players.filter((player) => player.connected);
  const selectedGame =
    roomState.games.find((game) => game.id === roomState.selectedGameId) ??
    roomState.games[0];
  const minPlayers = selectedGame?.minPlayers ?? 3;
  const missingPlayers = Math.max(0, minPlayers - connectedPlayers.length);
  const canStart =
    isHost &&
    Boolean(selectedGame?.enabled) &&
    connectedPlayers.length >= minPlayers;
  const hasAnyScore = roomState.players.some((player) => player.score > 0);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomState.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="stack-lg">
      <section className="card room-code-hero" aria-label="Código de sala">
        <span className="section-eyebrow">Código de sala</span>
        <div className="room-code-big">{roomState.roomCode}</div>
        <p className="muted-text text-center">
          Comparte este código para que los demás entren desde su celular.
        </p>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleCopyCode}
        >
          {copied ? "¡Código copiado!" : "Copiar código"}
        </button>
      </section>

      <section className="card" aria-label="Lista de jugadores">
        <div className="card-header">
          <h2 className="card-title">Jugadores</h2>
          <span className="pill pill-primary">
            {connectedPlayers.length} conectados
          </span>
        </div>

        <ul className="player-list">
          {roomState.players.map((player) => {
            const isMe = player.sessionId === mySessionId;
            const isPlayerHost = player.sessionId === roomState.hostSessionId;
            return (
              <li
                key={player.sessionId}
                className={`player-row${isMe ? " is-me" : ""}${
                  !player.connected ? " is-disconnected" : ""
                }`}
              >
                <div className="player-row-main">
                  <span
                    className={`status-dot${
                      player.connected ? " is-online" : " is-offline"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="player-name">{player.name}</span>
                </div>

                <div className="badge-row">
                  {hasAnyScore && (
                    <span className="badge badge-muted">{player.score} pts</span>
                  )}
                  {isMe && <span className="badge badge-primary">Tú</span>}
                  {isPlayerHost && (
                    <span className="badge badge-amber">Anfitrión</span>
                  )}
                  {!player.connected && (
                    <span className="badge badge-danger">Desconectado</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card" aria-label="Selección de juego">
        <div className="card-header">
          <h2 className="card-title">Elige un juego</h2>
          {!isHost && <span className="pill pill-muted">Elige el anfitrión</span>}
        </div>

        <div className="game-list">
          {roomState.games.map((game) => {
            const isSelected = roomState.selectedGameId === game.id;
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
                  if (isHost && game.enabled) {
                    onSelectGame(game.id);
                  }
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
                    Mínimo {game.minPlayers} jugadores
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="action-footer">
        {isHost ? (
          <div className="stack-sm">
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={!canStart}
              onClick={onStartGame}
            >
              Empezar partida
            </button>
            {missingPlayers > 0 && (
              <p className="muted-text text-center">
                Se necesitan al menos {minPlayers} jugadores conectados (
                {missingPlayers === 1
                  ? "falta 1 jugador"
                  : `faltan ${missingPlayers} jugadores`}
                ).
              </p>
            )}
          </div>
        ) : (
          <div className="card card-subtle text-center">
            <p className="muted-text">
              Esperando a que el anfitrión inicie la partida…
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
