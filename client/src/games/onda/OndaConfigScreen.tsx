import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import { NumberStepper } from "../../components/NumberStepper.tsx";
import type { OndaConfigSnapshot, PartyRoomSnapshot } from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { minPlayersOf } from "./ondaText.ts";
import { OndaMatchBar } from "./OndaSharedCards.tsx";

interface OndaConfigScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  onStartRound: () => void;
  onReturnToLobby: () => void;
}

function OndaSettingsCard({
  config,
  isHost,
  onUpdateConfig,
}: {
  config: OndaConfigSnapshot;
  isHost: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}) {
  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">La Onda</span>
          <h2 className="card-title">Configuración de la partida</h2>
        </div>
      </div>
      <p className="muted-text">
        {isHost
          ? "Define cuántas rondas jugarán y cuánto tiempo tendrá el grupo para fijar su posición."
          : "El anfitrión está ajustando las reglas de la partida."}
      </p>

      {isHost ? (
        <div className="stack-md">
          <NumberStepper
            id="onda-rounds"
            label="Rondas"
            helper="En cada ronda todos dan una pista una vez."
            value={config.rounds}
            min={1}
            max={5}
            step={1}
            disabled={false}
            onChange={(rounds) => onUpdateConfig({ rounds })}
          />
          <NumberStepper
            id="onda-turn-seconds"
            label="Tiempo por turno (seg)"
            helper="Tiempo para mover el indicador y fijar posición (30–300 s)."
            value={config.turnSeconds}
            min={30}
            max={300}
            step={15}
            disabled={false}
            onChange={(turnSeconds) => onUpdateConfig({ turnSeconds })}
          />
        </div>
      ) : (
        <div className="stack-sm">
          <div className="onda-summary-row">
            <span className="muted-text">Rondas</span>
            <strong>{formatCount(config.rounds, "ronda", "rondas")}</strong>
          </div>
          <div className="onda-summary-row">
            <span className="muted-text">Tiempo por turno</span>
            <strong>{config.turnSeconds} s</strong>
          </div>
        </div>
      )}
    </Card>
  );
}

function OndaScoringGuideCard() {
  return (
    <Card variant="subtle">
      <h3 className="card-title">Puntuación por cercanía</h3>
      <div className="onda-score-grid">
        <div className="onda-score-chip is-bullseye">
          <strong>±3</strong>
          <span>{formatCount(4, "punto", "puntos")}</span>
        </div>
        <div className="onda-score-chip is-close">
          <strong>±8</strong>
          <span>{formatCount(3, "punto", "puntos")}</span>
        </div>
        <div className="onda-score-chip is-mid">
          <strong>±15</strong>
          <span>{formatCount(2, "punto", "puntos")}</span>
        </div>
        <div className="onda-score-chip is-outer">
          <strong>±25</strong>
          <span>{formatCount(1, "punto", "puntos")}</span>
        </div>
      </div>
      <p className="field-helper">
        Quien da la pista gana el promedio redondeado de los puntos que obtenga
        el grupo en ese turno.
      </p>
    </Card>
  );
}

export function OndaConfigScreen({
  roomState,
  mySessionId,
  onUpdateConfig,
  onStartRound,
  onReturnToLobby,
}: OndaConfigScreenProps) {
  const { onda } = roomState;
  const isHost = roomState.hostSessionId === mySessionId;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const minPlayers = minPlayersOf(roomState);
  const canStart = connectedCount >= minPlayers;

  return (
    <div className="stack-lg">
      <OndaMatchBar
        onda={onda}
        badge={formatCount(connectedCount, "listo", "listos")}
      />

      <OndaSettingsCard
        config={onda.config}
        isHost={isHost}
        onUpdateConfig={onUpdateConfig}
      />

      <OndaScoringGuideCard />

      <HostActionFooter
        isHost={isHost}
        waitingText="Esperando a que el anfitrión comience la partida…"
      >
        <Button size="lg" block disabled={!canStart} onClick={onStartRound}>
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
