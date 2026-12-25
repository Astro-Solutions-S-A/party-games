import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import { NumberStepper } from "../../components/NumberStepper.tsx";
import type {
  PartyRoomSnapshot,
  VeintiunoConfigSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { VeintiunoGuideCard } from "./VeintiunoGuideCard.tsx";
import { VeintiunoMatchBar } from "./VeintiunoSharedCards.tsx";
import { minPlayersOf, type SendGameAction } from "./veintiunoText.ts";

function SettingsCard({
  config,
  isHost,
  onSendGameAction,
}: {
  config: VeintiunoConfigSnapshot;
  isHost: boolean;
  onSendGameAction: SendGameAction;
}) {
  const update = (patch: Record<string, unknown>) =>
    onSendGameAction("update_config", patch);
  return (
    <Card>
      <div>
        <span className="section-eyebrow">21 Mentiroso</span>
        <h2 className="card-title">Configuración de la partida</h2>
      </div>
      <div className="stack-md">
        <NumberStepper
          id="veintiuno-rounds"
          label="Rondas"
          helper="Cada ronda es una mano nueva para todos (1–5)."
          value={config.rounds}
          min={1}
          max={5}
          step={1}
          disabled={!isHost}
          onChange={(rounds) => update({ rounds })}
        />
        <NumberStepper
          id="veintiuno-draw-seconds"
          label="Tiempo para pedir (seg)"
          helper="Todos piden a la vez (15–60 s)."
          value={config.drawSeconds}
          min={15}
          max={60}
          step={5}
          disabled={!isHost}
          onChange={(drawSeconds) => update({ drawSeconds })}
        />
        <NumberStepper
          id="veintiuno-vote-seconds"
          label="Tiempo para votar (seg)"
          helper="Por cada jugador juzgado (10–30 s)."
          value={config.voteSeconds}
          min={10}
          max={30}
          step={5}
          disabled={!isHost}
          onChange={(voteSeconds) => update({ voteSeconds })}
        />
      </div>
    </Card>
  );
}

export function VeintiunoConfigScreen({
  roomState,
  mySessionId,
  onSendGameAction,
  onReturnToLobby,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onSendGameAction: SendGameAction;
  onReturnToLobby: () => void;
}) {
  const game = roomState.veintiuno;
  const isHost = roomState.hostSessionId === mySessionId;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);
  const canStart = connectedCount >= minPlayers;

  return (
    <div className="stack-lg">
      <VeintiunoMatchBar
        game={game}
        badge={formatCount(connectedCount, "listo", "listos")}
      />
      <SettingsCard
        config={game.config}
        isHost={isHost}
        onSendGameAction={onSendGameAction}
      />
      <VeintiunoGuideCard />
      <HostActionFooter
        isHost={isHost}
        waitingText="Esperando a que el anfitrión comience la partida…"
      >
        <Button
          size="lg"
          block
          disabled={!canStart}
          onClick={() => onSendGameAction("start_round")}
        >
          Comenzar partida
        </Button>
        {!canStart && (
          <p className="muted-text text-center">
            Se necesitan al menos{" "}
            {formatCount(minPlayers, "jugador", "jugadores")} conectados para
            iniciar.
          </p>
        )}
        <Button variant="ghost" block onClick={onReturnToLobby}>
          Volver a la sala de espera
        </Button>
      </HostActionFooter>
    </div>
  );
}
