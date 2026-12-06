import { useEffect } from "react";
import "./App.css";
import { ImpostorGameView } from "./games/impostor/ImpostorGameView.tsx";
import { usePartyRoom } from "./net/partyClient.ts";
import { HomeScreen } from "./screens/HomeScreen.tsx";
import { LobbyScreen } from "./screens/LobbyScreen.tsx";
import { RoomHeader } from "./screens/RoomHeader.tsx";

export default function App() {
  const {
    connectionStatus,
    roomState,
    sessionId,
    privateState,
    errorMessage,
    infoMessage,
    bootstrappingReconnect,
    createRoom,
    joinRoom,
    leaveRoom,
    selectGame,
    startGame,
    returnToLobby,
    newRound,
    openConfig,
    sendGameAction,
    clearError,
    clearInfo,
  } = usePartyRoom();

  useEffect(() => {
    if (!infoMessage) {
      return;
    }
    const timer = window.setTimeout(() => {
      clearInfo();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [infoMessage, clearInfo]);

  if (bootstrappingReconnect) {
    return (
      <main className="app-container center-screen">
        <section className="card text-center">
          <div className="waiting-box">
            <span className="spinner" aria-hidden="true" />
            <h1 className="card-title">Reconectando a tu sala…</h1>
            <p className="muted-text">
              Recuperando tu asiento y puntaje de la sesión anterior.
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (!roomState) {
    return (
      <HomeScreen
        isConnecting={
          connectionStatus === "connecting" ||
          connectionStatus === "reconnecting"
        }
        errorMessage={errorMessage}
        infoMessage={infoMessage}
        onCreateRoom={createRoom}
        onJoinRoom={joinRoom}
        onClearError={clearError}
        onClearInfo={clearInfo}
      />
    );
  }

  const activePrivateState =
    privateState && privateState.roundNumber === roomState.roundNumber
      ? privateState
      : null;

  const renderGameBody = () => {
    if (roomState.phase === "lobby") {
      return (
        <LobbyScreen
          roomState={roomState}
          mySessionId={sessionId}
          onSelectGame={selectGame}
          onStartGame={startGame}
        />
      );
    }

    switch (roomState.selectedGameId) {
      case "impostor":
        return (
          <ImpostorGameView
            roomState={roomState}
            mySessionId={sessionId}
            privateState={activePrivateState}
            onSendGameAction={sendGameAction}
            onNewRound={newRound}
            onOpenConfig={openConfig}
            onReturnToLobby={returnToLobby}
          />
        );
      default:
        return (
          <section className="card text-center">
            <h2 className="card-title">Juego no disponible</h2>
            <p className="muted-text">
              El juego seleccionado aún no está habilitado.
            </p>
            {roomState.hostSessionId === sessionId && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={returnToLobby}
              >
                Volver a la sala
              </button>
            )}
          </section>
        );
    }
  };

  return (
    <div className="app-shell">
      <RoomHeader
        roomState={roomState}
        mySessionId={sessionId}
        connectionStatus={connectionStatus}
        onLeave={() => {
          void leaveRoom();
        }}
      />

      <main className="app-container room-content">
        {infoMessage && (
          <div className="banner banner-info" role="status">
            <span>{infoMessage}</span>
            <button
              type="button"
              className="banner-close"
              onClick={clearInfo}
              aria-label="Cerrar aviso"
            >
              ×
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="banner banner-danger" role="alert">
            <span>{errorMessage}</span>
            <button
              type="button"
              className="banner-close"
              onClick={clearError}
              aria-label="Cerrar error"
            >
              ×
            </button>
          </div>
        )}

        <div
          key={`${roomState.phase}-${roomState.impostor.subPhase}`}
          className="screen-transition"
        >
          {renderGameBody()}
        </div>
      </main>
    </div>
  );
}
