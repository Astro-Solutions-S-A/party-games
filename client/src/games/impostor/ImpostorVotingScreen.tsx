import { useState } from "react";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { ImpostorRoleCard } from "./ImpostorRoleCard.tsx";

interface ImpostorVotingScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onCastVote: (targetSessionId: string) => void;
}

export function ImpostorVotingScreen({
  roomState,
  mySessionId,
  privateState,
  onCastVote,
}: ImpostorVotingScreenProps) {
  const [selectedTarget, setSelectedTarget] = useState<string>("");

  const { impostor, playersById } = roomState;
  const isRevote = impostor.subPhase === "revote";
  const ejectedSet = new Set(impostor.ejectedPlayerIds);
  const votedSet = new Set(impostor.votedPlayerIds);

  const isActivePlayer =
    impostor.roundPlayerIds.includes(mySessionId) &&
    !ejectedSet.has(mySessionId);
  const hasVoted = votedSet.has(mySessionId);

  const eligibleVoters = impostor.roundPlayerIds.filter((voterId) => {
    if (ejectedSet.has(voterId)) return false;
    if (!playersById[voterId]?.connected) return false;
    return impostor.voteCandidateIds.some((candId) => candId !== voterId);
  });

  const canVote =
    isActivePlayer &&
    !hasVoted &&
    impostor.voteCandidateIds.some((candId) => candId !== mySessionId);

  const votedEligibleCount = eligibleVoters.filter((id) =>
    votedSet.has(id),
  ).length;

  const handleConfirmVote = () => {
    if (!canVote || !selectedTarget || selectedTarget === mySessionId) {
      return;
    }
    onCastVote(selectedTarget);
  };

  return (
    <div className="stack-lg">
      <ImpostorRoleCard privateState={privateState} defaultHidden />

      {isRevote && (
        <section className="card card-alert-warning" role="status">
          <div className="stack-xs">
            <strong>¡Empate! Segunda votación</strong>
            <p className="muted-text">
              Solo se vota entre los jugadores empatados. Si vuelven a empatar,
              nadie será expulsado y la partida continuará.
            </p>
            {impostor.lastVoteOutcome.tallies.length > 0 && (
              <div className="tally-inline">
                {impostor.lastVoteOutcome.tallies.map((entry) => (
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

      <section className="card">
        <div className="card-header">
          <div>
            <span className="section-eyebrow">
              {isRevote ? "Desempate" : "Votación"}
            </span>
            <h2 className="card-title">¿Quién es el impostor?</h2>
          </div>
          <span className="pill pill-primary">
            {votedEligibleCount}/{eligibleVoters.length} votos
          </span>
        </div>

        {!isActivePlayer ? (
          <p className="muted-text">
            No puedes votar en esta ronda. Esperando el resultado de los demás
            jugadores…
          </p>
        ) : hasVoted ? (
          <div className="banner banner-success" role="status">
            <span>
              ¡Voto registrado! Esperando a que los demás terminen de votar…
            </span>
          </div>
        ) : (
          <p className="muted-text">
            Elige a un jugador para expulsar. No puedes votarte a ti mismo.
          </p>
        )}

        <div className="candidate-list" role="radiogroup" aria-label="Candidatos a expulsar">
          {impostor.voteCandidateIds.map((candidateId) => {
            const candidate = playersById[candidateId];
            const isSelf = candidateId === mySessionId;
            const isSelected = selectedTarget === candidateId;
            const isDisabled = !canVote || isSelf;

            return (
              <button
                key={candidateId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={isDisabled}
                className={`candidate-card${isSelected ? " is-selected" : ""}${
                  isSelf ? " is-self" : ""
                }`}
                onClick={() => {
                  if (!isDisabled) {
                    setSelectedTarget(candidateId);
                  }
                }}
              >
                <div className="candidate-main">
                  <span className="candidate-radio" aria-hidden="true" />
                  <span className="player-name">
                    {candidate?.name ?? "Jugador"}
                  </span>
                </div>
                <div className="badge-row">
                  {isSelf && (
                    <span className="badge badge-muted">
                      Tú (no disponible)
                    </span>
                  )}
                  {candidate && !candidate.connected && (
                    <span className="badge badge-danger">Desconectado</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {canVote && (
          <button
            type="button"
            className="btn btn-danger btn-lg btn-block"
            disabled={!selectedTarget}
            onClick={handleConfirmVote}
          >
            {selectedTarget
              ? `Votar por ${playersById[selectedTarget]?.name ?? "jugador"}`
              : "Selecciona un jugador"}
          </button>
        )}
      </section>

      <section className="card card-subtle">
        <div className="card-header">
          <h3 className="card-title">Progreso de votación</h3>
        </div>
        <ul className="player-list">
          {eligibleVoters.map((voterId) => {
            const voter = playersById[voterId];
            const done = votedSet.has(voterId);
            return (
              <li key={voterId} className="player-row">
                <span className="player-name">{voter?.name ?? "Jugador"}</span>
                <span
                  className={`badge ${done ? "badge-success" : "badge-amber"}`}
                >
                  {done ? "Ya votó" : "Votando…"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
