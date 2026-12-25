import {
  MatchResults,
  MatchResultsFooter,
} from "../../components/MatchResults.tsx";
import type {
  PartyRoomSnapshot,
  VeintiunoPrivateState,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { VeintiunoGuideCard } from "./VeintiunoGuideCard.tsx";
import {
  VeintiunoMatchBar,
  VeintiunoSpectatorBanner,
} from "./VeintiunoSharedCards.tsx";
import {
  endReasonText,
  isVeintiunoSpectator,
  minPlayersOf,
} from "./veintiunoText.ts";

export function VeintiunoResultsScreen({
  roomState,
  mySessionId,
  privateState,
  onNewRound,
  onOpenConfig,
  onReturnToLobby,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: VeintiunoPrivateState | null;
  onNewRound: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}) {
  const game = roomState.veintiuno;
  const isSpectator = isVeintiunoSpectator(game, mySessionId, privateState);
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);

  return (
    <div className="stack-md">
      <VeintiunoMatchBar game={game} badge="Resultados" />
      {isSpectator && <VeintiunoSpectatorBanner />}
      <MatchResults
        eyebrow="Resultados"
        title="Fin de la partida"
        subtitle={endReasonText(game.result.reason)}
        entries={game.result.entries}
        mySessionId={mySessionId}
        detailsTitle="Reglas y puntos"
        details={<VeintiunoGuideCard />}
        footer={
          <MatchResultsFooter
            isHost={roomState.hostSessionId === mySessionId}
            connectedCount={connectedCount}
            minPlayers={minPlayers}
            waitingText="Esperando a que el anfitrión inicie otra partida o vuelva a la sala…"
            newMatchLabel="Nueva partida"
            minPlayersText={`Se necesitan al menos ${formatCount(minPlayers, "jugador", "jugadores")} conectados.`}
            returnLabel="Volver a la sala de espera"
            onNewMatch={onNewRound}
            onOpenConfig={onOpenConfig}
            onReturnToLobby={onReturnToLobby}
          />
        }
      />
    </div>
  );
}
