import { Button } from "../../components/Button.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import type { PartyRoomSnapshot } from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { minPlayersOf } from "./numeroText.ts";
import { NumeroRangeCard } from "./NumeroRangeCard.tsx";
import { NumeroRulesCard } from "./NumeroRulesCard.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";
import { NumeroThemeCard } from "./NumeroThemeCard.tsx";

interface NumeroConfigScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  onStartRound: () => void;
  onReturnToLobby: () => void;
}

export function NumeroConfigScreen({
  roomState,
  mySessionId,
  onUpdateConfig,
  onStartRound,
  onReturnToLobby,
}: NumeroConfigScreenProps) {
  const { numero } = roomState;
  const isHost = roomState.hostSessionId === mySessionId;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);
  const needsLabel =
    numero.config.themeId === "personalizado" &&
    numero.config.customLabel.trim() === "";
  const canStart = connectedCount >= minPlayers && !needsLabel;

  return (
    <div className="stack-lg">
      <NumeroThemeBar
        numero={numero}
        extra={formatCount(connectedCount, "listo", "listos")}
      />
      <NumeroThemeCard
        numero={numero}
        editable={isHost}
        onUpdateConfig={onUpdateConfig}
      />
      <NumeroRangeCard
        numero={numero}
        editable={isHost}
        onUpdateConfig={onUpdateConfig}
      />
      <NumeroRulesCard
        config={numero.config}
        editable={isHost}
        onUpdateConfig={onUpdateConfig}
      />
      <HostActionFooter
        isHost={isHost}
        waitingText="Esperando a que el anfitrión comience la partida…"
      >
        <Button size="lg" block disabled={!canStart} onClick={onStartRound}>
          Comenzar partida
        </Button>
        {connectedCount < minPlayers && (
          <p className="muted-text text-center">
            Se necesitan al menos {minPlayers} jugadores conectados para iniciar.
          </p>
        )}
        {needsLabel && (
          <p className="muted-text text-center">
            Guarda el nombre del tema personalizado para iniciar.
          </p>
        )}
        <Button variant="ghost" block onClick={onReturnToLobby}>
          Volver a la sala de espera
        </Button>
      </HostActionFooter>
    </div>
  );
}
