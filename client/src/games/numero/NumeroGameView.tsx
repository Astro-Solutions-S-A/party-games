import { Card } from "../../components/Card.tsx";
import type {
  GamePrivateState,
  NumeroPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { NumeroAssignmentScreen } from "./NumeroAssignmentScreen.tsx";
import { NumeroConfigScreen } from "./NumeroConfigScreen.tsx";
import { NumeroPlayScreen } from "./NumeroPlayScreen.tsx";
import { NumeroResultsScreen } from "./NumeroResultsScreen.tsx";
import type { SendGameAction } from "./numeroText.ts";

interface NumeroGameViewProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: GamePrivateState | null;
  entryFeedback: string | null;
  onSendGameAction: SendGameAction;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

/** Only trust a private state that belongs to El número and to the visible sub-phase. */
function matchingPrivateState(
  privateState: GamePrivateState | null,
  subPhase: string,
): NumeroPrivateState | null {
  return privateState?.gameId === "el-numero" &&
    privateState.subPhase === subPhase
    ? privateState
    : null;
}

function PreparingCard() {
  return (
    <Card className="text-center">
      <div className="waiting-box">
        <span className="spinner" aria-hidden="true" />
        <p className="muted-text">Preparando la partida…</p>
      </div>
    </Card>
  );
}

export function NumeroGameView({
  roomState,
  mySessionId,
  privateState,
  entryFeedback,
  onSendGameAction,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: NumeroGameViewProps) {
  const { numero } = roomState;
  const activePrivate = matchingPrivateState(privateState, numero.subPhase);

  if (roomState.phase === "config") {
    return (
      <NumeroConfigScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onUpdateConfig={(patch) => onSendGameAction("update_config", patch)}
        onStartRound={() => onSendGameAction("start_round")}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  if (roomState.phase === "results" || numero.subPhase === "results") {
    return (
      <NumeroResultsScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onNewRound={onNewRound}
        onOpenConfig={onOpenConfig}
        onReturnToLobby={onReturnToLobby}
      />
    );
  }

  if (numero.subPhase === "assignment") {
    return (
      <NumeroAssignmentScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
        entryFeedback={entryFeedback}
        onSendGameAction={onSendGameAction}
      />
    );
  }

  if (numero.subPhase === "playing") {
    return (
      <NumeroPlayScreen
        roomState={roomState}
        mySessionId={mySessionId}
        privateState={activePrivate}
        onSendGameAction={onSendGameAction}
      />
    );
  }

  return <PreparingCard />;
}
