import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { ImpostorRoleCard } from "./ImpostorRoleCard.tsx";

interface ImpostorTurnsScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onNextTurn: () => void;
  onToggleVoteRequest: (wantVote: boolean) => void;
}

export function ImpostorTurnsScreen({
  roomState,
  mySessionId,
  privateState,
  onNextTurn,
  onToggleVoteRequest,
}: ImpostorTurnsScreenProps) {
  const { impostor, playersById } = roomState;
  const ejectedSet = new Set(impostor.ejectedPlayerIds);
  const voteRequestSet = new Set(impostor.voteRequestIds);

  const isParticipant = impostor.roundPlayerIds.includes(mySessionId);
  const isEjected = ejectedSet.has(mySessionId);
  const isActive = isParticipant && !isEjected;
  const isMyTurn = isActive && impostor.currentTurnSessionId === mySessionId;
  const currentTurnPlayer = playersById[impostor.currentTurnSessionId];
  const hasRequestedVote = voteRequestSet.has(mySessionId);

  const { lastVoteOutcome } = impostor;
  const showLastVoteBanner =
    lastVoteOutcome.outcomeType === "ejected" ||
    lastVoteOutcome.outcomeType === "tie_no_ejection";

  return (
    <div className="stack-lg">
      <ImpostorRoleCard privateState={privateState} />

      {showLastVoteBanner && (
        <section
          className={`card ${
            lastVoteOutcome.outcomeType === "ejected"
              ? "card-alert-warning"
              : "card-alert-info"
          }`}
          role="status"
        >
          <div className="stack-xs">
            {lastVoteOutcome.outcomeType === "ejected" ? (
              <>
                <strong>
                  {lastVoteOutcome.ejectedName} fue expulsado y NO era el
                  impostor.
                </strong>
                <span className="muted-text">
                  El impostor sigue oculto entre ustedes. Continúan los turnos.
                </span>
              </>
            ) : (
              <>
                <strong>Segundo empate: nadie fue expulsado.</strong>
                <span className="muted-text">
                  La partida continúa con los mismos jugadores.
                </span>
              </>
            )}

            {lastVoteOutcome.tallies.length > 0 && (
              <div className="tally-inline">
                {lastVoteOutcome.tallies.map((entry) => (
                  <span key={entry.targetSessionId} className="chip chip-sm">
                    {entry.targetName}: {entry.votes}{" "}
                    {entry.votes === 1 ? "voto" : "votos"}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {isEjected && (
        <div className="banner banner-warning" role="status">
          <span>
            Fuiste expulsado en esta ronda. Puedes seguir observando hasta que
            termine.
          </span>
        </div>
      )}

      <section
        className={`card turn-banner${isMyTurn ? " is-my-turn" : ""}`}
        aria-live="polite"
      >
        <div className="turn-banner-top">
          <span className="section-eyebrow">Turno #{impostor.turnNumber}</span>
          <span className="pill pill-amber">En juego</span>
        </div>
        <div className="turn-player-name">
          {isMyTurn
            ? "¡Es tu turno!"
            : currentTurnPlayer
              ? `Turno de ${currentTurnPlayer.name}`
              : "Esperando jugador…"}
        </div>
        <p className="muted-text">
          {isMyTurn
            ? "Di tu pista en voz alta y presiona «Siguiente jugador» cuando termines."
            : "Escucha la pista con atención. Cuando quieran votar, presionen «Votar»."}
        </p>

        {isMyTurn && (
          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={onNextTurn}
          >
            Siguiente jugador
          </button>
        )}
      </section>

      {isActive && (
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">¿Listos para votar?</h3>
            <span className="pill pill-primary">
              {impostor.voteRequestIds.length}/{impostor.voteRequestsNeeded}{" "}
              necesarios
            </span>
          </div>
          <p className="muted-text">
            La votación comienza automáticamente cuando la mayoría de los
            jugadores conectados presione «Votar».
          </p>
          <button
            type="button"
            className={`btn btn-lg btn-block ${
              hasRequestedVote ? "btn-warning" : "btn-secondary"
            }`}
            onClick={() => onToggleVoteRequest(!hasRequestedVote)}
          >
            {hasRequestedVote
              ? `Listo para votar (${impostor.voteRequestIds.length}/${impostor.voteRequestsNeeded}) · Cancelar`
              : `Votar (${impostor.voteRequestIds.length}/${impostor.voteRequestsNeeded})`}
          </button>
        </section>
      )}

      <section className="card" aria-label="Orden de turnos">
        <div className="card-header">
          <h3 className="card-title">Orden de turnos</h3>
        </div>
        <ul className="player-list">
          {impostor.roundPlayerIds.map((id) => {
            const player = playersById[id];
            const isCurrent = id === impostor.currentTurnSessionId;
            const playerEjected = ejectedSet.has(id);
            const playerWantsVote = voteRequestSet.has(id);
            const isConnected = player?.connected ?? false;

            return (
              <li
                key={id}
                className={`player-row${isCurrent ? " is-current-turn" : ""}${
                  playerEjected ? " is-ejected" : ""
                }${!isConnected ? " is-disconnected" : ""}`}
              >
                <div className="player-row-main">
                  <span
                    className={`status-dot${
                      playerEjected
                        ? " is-ejected-dot"
                        : isConnected
                          ? " is-online"
                          : " is-offline"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="player-name">
                    {player?.name ?? "Jugador"}
                  </span>
                </div>

                <div className="badge-row">
                  {id === mySessionId && (
                    <span className="badge badge-primary">Tú</span>
                  )}
                  {isCurrent && (
                    <span className="badge badge-amber">En turno</span>
                  )}
                  {playerWantsVote && !playerEjected && (
                    <span className="badge badge-success">Quiere votar</span>
                  )}
                  {playerEjected && (
                    <span className="badge badge-danger">Expulsado</span>
                  )}
                  {!isConnected && !playerEjected && (
                    <span className="badge badge-muted">Desconectado</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
