import { useState } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { VoteTallyChips } from "../../components/VoteTallyChips.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
  PlayerSnapshot,
} from "../../net/types.ts";
import { ImpostorRoleCard } from "./ImpostorRoleCard.tsx";
import { pluralize } from "../../utils/pluralize.ts";

interface ImpostorVotingScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onCastVote: (targetSessionId: string) => void;
}

function CandidateRow({
  candidate,
  isSelf,
  isSelected,
  isDisabled,
  onSelect,
}: {
  candidate: PlayerSnapshot | undefined;
  isSelf: boolean;
  isSelected: boolean;
  isDisabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      disabled={isDisabled}
      className={`candidate-card${isSelected ? " is-selected" : ""}${
        isSelf ? " is-self" : ""
      }`}
      onClick={() => {
        if (!isDisabled) onSelect();
      }}
    >
      <div className="candidate-main">
        <span className="candidate-radio" aria-hidden="true" />
        <span className="player-name">{candidate?.name ?? "Jugador"}</span>
      </div>
      <div className="badge-row">
        {isSelf && (
          <span className="badge badge-muted">Tú (no disponible)</span>
        )}
        {candidate && !candidate.connected && (
          <span className="badge badge-danger">Desconectado</span>
        )}
      </div>
    </button>
  );
}

interface VotingBallotCardProps {
  isRevote: boolean;
  isActivePlayer: boolean;
  hasVoted: boolean;
  canVote: boolean;
  votedCount: number;
  eligibleCount: number;
  candidateIds: string[];
  playersById: Record<string, PlayerSnapshot>;
  mySessionId: string;
  onCastVote: (targetSessionId: string) => void;
}

function BallotStatusNotice({
  isActivePlayer,
  hasVoted,
}: {
  isActivePlayer: boolean;
  hasVoted: boolean;
}) {
  if (!isActivePlayer) {
    return (
      <p className="muted-text">
        No puedes votar en esta ronda. Esperando el resultado de los demás
        jugadores…
      </p>
    );
  }
  if (hasVoted) {
    return (
      <Banner variant="success">
        <span>
          ¡Voto registrado! Esperando a que los demás terminen de votar…
        </span>
      </Banner>
    );
  }
  return (
    <p className="muted-text">
      Elige a un jugador para expulsar. No puedes votarte a ti mismo.
    </p>
  );
}

function VotingBallotCard({
  isRevote,
  isActivePlayer,
  hasVoted,
  canVote,
  votedCount,
  eligibleCount,
  candidateIds,
  playersById,
  mySessionId,
  onCastVote,
}: VotingBallotCardProps) {
  const [selectedTarget, setSelectedTarget] = useState<string>("");

  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">
            {isRevote ? "Desempate" : "Votación"}
          </span>
          <h2 className="card-title">¿Quién es el impostor?</h2>
        </div>
        <span className="pill pill-primary">
          {votedCount}/{eligibleCount} {pluralize(eligibleCount, "voto", "votos")}
        </span>
      </div>

      <BallotStatusNotice isActivePlayer={isActivePlayer} hasVoted={hasVoted} />

      <div
        className="candidate-list"
        role="radiogroup"
        aria-label="Candidatos a expulsar"
      >
        {candidateIds.map((candidateId) => (
          <CandidateRow
            key={candidateId}
            candidate={playersById[candidateId]}
            isSelf={candidateId === mySessionId}
            isSelected={selectedTarget === candidateId}
            isDisabled={!canVote || candidateId === mySessionId}
            onSelect={() => setSelectedTarget(candidateId)}
          />
        ))}
      </div>

      {canVote && (
        <Button
          variant="danger"
          size="lg"
          block
          disabled={!selectedTarget}
          onClick={() => {
            if (selectedTarget && selectedTarget !== mySessionId) {
              onCastVote(selectedTarget);
            }
          }}
        >
          {selectedTarget
            ? `Votar por ${playersById[selectedTarget]?.name ?? "jugador"}`
            : "Selecciona un jugador"}
        </Button>
      )}
    </Card>
  );
}

function VotingProgressCard({
  eligibleVoters,
  playersById,
  votedSet,
}: {
  eligibleVoters: string[];
  playersById: Record<string, PlayerSnapshot>;
  votedSet: Set<string>;
}) {
  const items: PlayerListItem[] = eligibleVoters.map((voterId) => {
    const done = votedSet.has(voterId);
    return {
      id: voterId,
      name: playersById[voterId]?.name ?? "Jugador",
      badges: [
        {
          label: done ? "Ya votó" : "Votando…",
          tone: done ? "success" : "amber",
        },
      ],
    };
  });

  return (
    <Card variant="subtle">
      <div className="card-header">
        <h3 className="card-title">Progreso de votación</h3>
      </div>
      <PlayerList items={items} />
    </Card>
  );
}

export function ImpostorVotingScreen({
  roomState,
  mySessionId,
  privateState,
  onCastVote,
}: ImpostorVotingScreenProps) {
  const { impostor, playersById } = roomState;
  const isRevote = impostor.subPhase === "revote";
  const ejectedSet = new Set(impostor.ejectedPlayerIds);
  const votedSet = new Set(impostor.votedPlayerIds);

  const isActivePlayer =
    impostor.roundPlayerIds.includes(mySessionId) &&
    !ejectedSet.has(mySessionId);
  const hasVoted = votedSet.has(mySessionId);

  const eligibleVoters = impostor.roundPlayerIds.filter(
    (voterId) =>
      !ejectedSet.has(voterId) &&
      Boolean(playersById[voterId]?.connected) &&
      impostor.voteCandidateIds.some((candId) => candId !== voterId),
  );
  const canVote =
    isActivePlayer &&
    !hasVoted &&
    impostor.voteCandidateIds.some((candId) => candId !== mySessionId);
  const votedEligibleCount = eligibleVoters.filter((id) =>
    votedSet.has(id),
  ).length;

  return (
    <div className="stack-lg">
      <ImpostorRoleCard privateState={privateState} defaultHidden />

      {isRevote && (
        <Card variant="warning" role="status">
          <div className="stack-xs">
            <strong>¡Empate! Segunda votación</strong>
            <p className="muted-text">
              Solo se vota entre los jugadores empatados. Si vuelven a empatar,
              nadie será expulsado y la partida continuará.
            </p>
            <VoteTallyChips tallies={impostor.lastVoteOutcome.tallies} />
          </div>
        </Card>
      )}

      <VotingBallotCard
        isRevote={isRevote}
        isActivePlayer={isActivePlayer}
        hasVoted={hasVoted}
        canVote={canVote}
        votedCount={votedEligibleCount}
        eligibleCount={eligibleVoters.length}
        candidateIds={impostor.voteCandidateIds}
        playersById={playersById}
        mySessionId={mySessionId}
        onCastVote={onCastVote}
      />

      <VotingProgressCard
        eligibleVoters={eligibleVoters}
        playersById={playersById}
        votedSet={votedSet}
      />
    </div>
  );
}
