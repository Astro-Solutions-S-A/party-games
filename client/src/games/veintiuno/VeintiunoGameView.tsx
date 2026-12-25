import { useLayoutEffect } from "react";
import { Card } from "../../components/Card.tsx";
import type {
  GamePrivateState,
  PartyRoomSnapshot,
  VeintiunoPrivateState,
} from "../../net/types.ts";
import { VeintiunoConfigScreen } from "./VeintiunoConfigScreen.tsx";
import { VeintiunoDrawingScreen } from "./VeintiunoDrawingScreen.tsx";
import { VeintiunoResultsScreen } from "./VeintiunoResultsScreen.tsx";
import { VeintiunoRevealScreen } from "./VeintiunoRevealScreen.tsx";
import { VeintiunoVotingScreen } from "./VeintiunoVotingScreen.tsx";
import type { SendGameAction } from "./veintiunoText.ts";

interface VeintiunoGameViewProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: GamePrivateState | null;
  onSendGameAction: SendGameAction;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

/** Secrets from another sub-phase are stale and never rendered. */
function matchingPrivateState(
  privateState: GamePrivateState | null,
  subPhase: string,
): VeintiunoPrivateState | null {
  return privateState?.gameId === "veintiuno" &&
    privateState.subPhase === subPhase
    ? privateState
    : null;
}

export function VeintiunoGameView(props: VeintiunoGameViewProps) {
  const { roomState, mySessionId, onSendGameAction } = props;
  const { subPhase, turnNumber, lastReveal } = roomState.veintiuno;
  const privateState = matchingPrivateState(props.privateState, subPhase);
  const screen = { roomState, mySessionId, privateState };

  // Scroll carries over and would open a screen mid-page. turnNumber changes with each
  // judged hand, which covers back-to-back reveals that share a sub-phase.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [subPhase, turnNumber]);

  if (roomState.phase === "config" || subPhase === "config") {
    return (
      <VeintiunoConfigScreen
        roomState={roomState}
        mySessionId={mySessionId}
        onSendGameAction={onSendGameAction}
        onReturnToLobby={props.onReturnToLobby}
      />
    );
  }
  if (roomState.phase === "results" || subPhase === "results") {
    return (
      <VeintiunoResultsScreen
        {...screen}
        onNewRound={props.onNewRound}
        onOpenConfig={props.onOpenConfig}
        onReturnToLobby={props.onReturnToLobby}
      />
    );
  }
  if (subPhase === "drawing") {
    return <VeintiunoDrawingScreen {...screen} onSendGameAction={onSendGameAction} />;
  }
  if (subPhase === "voting") {
    return <VeintiunoVotingScreen {...screen} onSendGameAction={onSendGameAction} />;
  }
  if (subPhase === "reveal" && lastReveal.sessionId !== "") {
    return <VeintiunoRevealScreen {...screen} />;
  }

  return (
    <Card className="text-center">
      <div className="waiting-box">
        <span className="spinner" aria-hidden="true" />
        <p className="muted-text">Preparando 21 Mentiroso…</p>
      </div>
    </Card>
  );
}
