import { useEffect, useState } from "react";
import { AppShell } from "./components/AppShell.tsx";
import { Banner } from "./components/Banner.tsx";
import { Button } from "./components/Button.tsx";
import { Card } from "./components/Card.tsx";
import { MessageBanners } from "./components/MessageBanners.tsx";
import { ImpostorGameView } from "./games/impostor/ImpostorGameView.tsx";
import { NumeroGameView } from "./games/numero/NumeroGameView.tsx";
import { OndaGameView } from "./games/onda/OndaGameView.tsx";
import { VeintiunoGameView } from "./games/veintiuno/VeintiunoGameView.tsx";
import { resolveGameRoute } from "./net/gameRoute.ts";
import { entryFeedbackFor } from "./net/inlineFeedback.ts";
import type { PartyRoomSnapshot } from "./net/types.ts";
import { usePartyRoom, type UsePartyRoomResult } from "./net/partyClient.ts";
import { ConfigWaitingScreen } from "./screens/ConfigWaitingScreen.tsx";
import { HomeScreen } from "./screens/HomeScreen.tsx";
import { LobbyScreen } from "./screens/LobbyScreen.tsx";
import { RoomHeader } from "./screens/RoomHeader.tsx";
import { Scoreboard } from "./screens/Scoreboard.tsx";

function BootstrappingCard() {
  return (
    <Card className="text-center">
      <div className="waiting-box">
        <span className="spinner" aria-hidden="true" />
        <h1 className="card-title">Reconectando a tu sala…</h1>
        <p className="muted-text">
          Recuperando tu asiento y puntaje de la sesión anterior.
        </p>
      </div>
    </Card>
  );
}

function UnavailableGameCard({
  isHost,
  onReturnToLobby,
}: {
  isHost: boolean;
  onReturnToLobby: () => void;
}) {
  return (
    <Card className="text-center">
      <h2 className="card-title">Juego no disponible</h2>
      <p className="muted-text">
        El juego seleccionado aún no está habilitado.
      </p>
      {isHost && (
        <Button onClick={onReturnToLobby}>Volver a la sala</Button>
      )}
    </Card>
  );
}

function renderSelectedGame(
  route: ReturnType<typeof resolveGameRoute>,
  party: UsePartyRoomResult,
  roomState: PartyRoomSnapshot,
) {
  const { sessionId, privateState } = party;
  const entryFeedback = entryFeedbackFor(party.errorMessage, party.errorCode);
  const shared = {
    roomState,
    mySessionId: sessionId,
    onSendGameAction: party.sendGameAction,
    onNewRound: party.newRound,
    onOpenConfig: party.openConfig,
    onReturnToLobby: party.returnToLobby,
  };

  if (route === "impostor") {
    const activePrivate =
      privateState?.gameId === "impostor" &&
      privateState.roundNumber === roomState.roundNumber
        ? privateState
        : null;
    return (
      <ImpostorGameView
        {...shared}
        privateState={activePrivate}
        entryFeedback={entryFeedback}
      />
    );
  }
  if (route === "el-numero") {
    return (
      <NumeroGameView
        {...shared}
        privateState={privateState}
        entryFeedback={entryFeedback}
      />
    );
  }
  if (route === "la-onda") {
    return <OndaGameView {...shared} privateState={privateState} />;
  }
  if (route === "veintiuno") {
    return <VeintiunoGameView {...shared} privateState={privateState} />;
  }
  return (
    <UnavailableGameCard
      isHost={roomState.hostSessionId === sessionId}
      onReturnToLobby={party.returnToLobby}
    />
  );
}

function ActiveRoomBody({ party }: { party: UsePartyRoomResult }) {
  const { roomState, sessionId } = party;
  if (!roomState) return null;

  const route = resolveGameRoute(roomState);
  if (route === "syncing") return <BootstrappingCard />;
  if (route === "lobby") {
    return (
      <LobbyScreen
        roomState={roomState}
        mySessionId={sessionId}
        onSelectGame={party.selectGame}
        onStartGame={party.startGame}
        onResetScores={party.resetScores}
      />
    );
  }
  if (
    route !== "unavailable" &&
    roomState.phase === "config" &&
    roomState.hostSessionId !== sessionId
  ) {
    return (
      <ConfigWaitingScreen roomState={roomState} mySessionId={sessionId} />
    );
  }
  return renderSelectedGame(route, party, roomState);
}

function RoomTopSlot({
  party,
  showScoreboard,
}: {
  party: UsePartyRoomResult;
  showScoreboard: boolean;
}) {
  const { roomState } = party;
  if (!roomState) return null;

  return (
    <>
      {party.connectionStatus === "reconnecting" && (
        <Banner variant="warning" ariaLive="polite">
          <span className="spinner spinner-sm" aria-hidden="true" />
          <span>Conexión perdida. Reconectando con la sala…</span>
        </Banner>
      )}
      {showScoreboard &&
        !(
          roomState.phase === "config" &&
          roomState.hostSessionId !== party.sessionId
        ) && (
        <Scoreboard
          players={roomState.players}
          hostSessionId={roomState.hostSessionId}
          mySessionId={party.sessionId}
          title="Puntajes de la sala"
        />
      )}
      <MessageBanners
        infoMessage={party.infoMessage}
        errorMessage={party.errorMessage}
        onClearInfo={party.clearInfo}
        onClearError={party.clearError}
      />
    </>
  );
}

function screenKeyFor(roomState: PartyRoomSnapshot): string {
  const subPhases: Record<string, string> = {
    "el-numero": `numero-${roomState.numero.subPhase}`,
    "la-onda": `onda-${roomState.onda.subPhase}`,
    veintiuno: `veintiuno-${roomState.veintiuno.subPhase}`,
  };
  const subPhase =
    subPhases[roomState.selectedGameId] ?? roomState.impostor.subPhase;
  return `${roomState.phase}-${subPhase}`;
}

export default function App() {
  const party = usePartyRoom();
  const [showScoreboard, setShowScoreboard] = useState(false);

  useEffect(() => {
    if (!party.infoMessage) return;
    const timer = window.setTimeout(party.clearInfo, 4500);
    return () => window.clearTimeout(timer);
  }, [party.infoMessage, party.clearInfo]);

  if (party.bootstrappingReconnect) {
    return (
      <AppShell centered>
        <BootstrappingCard />
      </AppShell>
    );
  }

  if (!party.roomState) {
    return (
      <AppShell>
        <HomeScreen
          isConnecting={
            party.connectionStatus === "connecting" ||
            party.connectionStatus === "reconnecting"
          }
          errorMessage={party.errorMessage}
          infoMessage={party.infoMessage}
          onCreateRoom={party.createRoom}
          onJoinRoom={party.joinRoom}
          onClearError={party.clearError}
          onClearInfo={party.clearInfo}
        />
      </AppShell>
    );
  }

  const { roomState } = party;

  return (
    <AppShell
      header={
        <RoomHeader
          roomState={roomState}
          showScoreboard={showScoreboard}
          onToggleScoreboard={() => setShowScoreboard((prev) => !prev)}
          onLeave={() => {
            setShowScoreboard(false);
            void party.leaveRoom();
          }}
        />
      }
      topSlot={<RoomTopSlot party={party} showScoreboard={showScoreboard} />}
      screenKey={screenKeyFor(roomState)}
    >
      <ActiveRoomBody party={party} />
    </AppShell>
  );
}
