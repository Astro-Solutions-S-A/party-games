import { Card } from "../../components/Card.tsx";
import type {
  GamePrivateState,
  OndaPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { OndaClueScreen } from "./OndaClueScreen.tsx";
import { OndaConfigScreen } from "./OndaConfigScreen.tsx";
import { OndaGuessingScreen } from "./OndaGuessingScreen.tsx";
import { OndaResultsScreen } from "./OndaResultsScreen.tsx";
import { OndaRevealScreen } from "./OndaRevealScreen.tsx";
import type { SendGameAction } from "./ondaText.ts";

interface OndaGameViewProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: GamePrivateState | null;
  onSendGameAction: SendGameAction;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

function matchingOndaPrivateState(
  privateState: GamePrivateState | null,
  subPhase: string,
): OndaPrivateState | null {
  return privateState?.gameId === "la-onda" &&
    privateState.subPhase === subPhase
    ? privateState
    : null;
}

function OndaPreparingCard() {
  return (
    <Card className="text-center">
      <div className="waiting-box">
        <span className="spinner" aria-hidden="true" />
        <p className="muted-text">Preparando La Onda…</p>
      </div>
    </Card>
  );
}

export function OndaGameView({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: OndaGameViewProps) {
  const { onda } = roomState;
  const activePrivate = matchingOndaPrivateState(privateState, onda.subPhase);

  if (roomState.phase === "config" || onda.subPhase === "config") {
    return (
      <OndaConfigScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onUpdateConfig={(patch) => onSendGameAction("update_config", patch)}
        onStartRound={() => onSendGameAction("start_round")}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  if (roomState.phase === "results" || onda.subPhase === "results") {
    return (
      <OndaResultsScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
        onNewRound={onNewRound}
        onOpenConfig={onOpenConfig}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  if (onda.subPhase === "clue") {
    return (
      <OndaClueScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
        onSendGameAction={onSendGameAction}
      />
    );
  }

  if (onda.subPhase === "guessing") {
    return (
      <OndaGuessingScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
        onSendGameAction={onSendGameAction}
      />
    );
  }

  if (onda.subPhase === "reveal") {
    return (
      <OndaRevealScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
      />
    );
  }

  return <OndaPreparingCard />;
}
