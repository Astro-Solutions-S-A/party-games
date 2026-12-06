import { Card } from "../../components/Card.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { ImpostorConfigScreen } from "./ImpostorConfigScreen.tsx";
import { ImpostorGuessScreen } from "./ImpostorGuessScreen.tsx";
import { ImpostorResultsScreen } from "./ImpostorResultsScreen.tsx";
import { ImpostorSubmissionScreen } from "./ImpostorSubmissionScreen.tsx";
import { ImpostorTurnsScreen } from "./ImpostorTurnsScreen.tsx";
import { ImpostorVotingScreen } from "./ImpostorVotingScreen.tsx";

interface ImpostorGameViewProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  entryFeedback?: string | null;
  onSendGameAction: (action: string, payload?: Record<string, unknown>) => void;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function renderRoundSubPhase(
  roomState: PartyRoomSnapshot,
  mySessionId: string,
  privateState: ImpostorPrivateState | null,
  onSendGameAction: (action: string, payload?: Record<string, unknown>) => void,
  entryFeedback: string | null,
) {
  const { impostor } = roomState;

  switch (impostor.subPhase) {
    case "submission":
      return (
        <ImpostorSubmissionScreen
          roomState={roomState}
          mySessionId={mySessionId}
          privateState={privateState}
          entryFeedback={entryFeedback}
          onSubmitEntry={(text) => onSendGameAction("submit_entry", { text })}
          onRemoveEntry={(text) => onSendGameAction("remove_entry", { text })}
          onUpdateConfig={(patch) => onSendGameAction("update_config", patch)}
        />
      );
    case "turns":
      return (
        <ImpostorTurnsScreen
          roomState={roomState}
          mySessionId={mySessionId}
          privateState={privateState}
          onNextTurn={() => onSendGameAction("next_turn")}
          onToggleVoteRequest={(wantVote) =>
            onSendGameAction("request_vote", { wantVote })
          }
        />
      );
    case "voting":
    case "revote":
      return (
        <ImpostorVotingScreen
          key={`vote-${roomState.roundNumber}-${impostor.voteRound}`}
          roomState={roomState}
          mySessionId={mySessionId}
          privateState={privateState}
          onCastVote={(targetSessionId) =>
            onSendGameAction("cast_vote", { targetSessionId })
          }
        />
      );
    case "impostor_guess":
      return (
        <ImpostorGuessScreen
          roomState={roomState}
          mySessionId={mySessionId}
          privateState={privateState}
          onGuessSecret={(guess) => onSendGameAction("guess_secret", { guess })}
          onSkipGuess={() => onSendGameAction("skip_guess")}
        />
      );
    default:
      return (
        <Card className="text-center">
          <div className="waiting-box">
            <span className="spinner" aria-hidden="true" />
            <p className="muted-text">Preparando la partida…</p>
          </div>
        </Card>
      );
  }
}

export function ImpostorGameView({
  roomState,
  mySessionId,
  privateState,
  entryFeedback = null,
  onSendGameAction,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: ImpostorGameViewProps) {
  if (roomState.phase === "config") {
    return (
      <ImpostorConfigScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onUpdateConfig={(patch) => onSendGameAction("update_config", patch)}
        onStartRound={() => onSendGameAction("start_round")}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  if (roomState.phase === "results" || roomState.impostor.subPhase === "results") {
    return (
      <ImpostorResultsScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onNewRound={onNewRound}
        onOpenConfig={onOpenConfig}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  return renderRoundSubPhase(
    roomState,
    mySessionId,
    privateState,
    onSendGameAction,
    entryFeedback,
  );
}
