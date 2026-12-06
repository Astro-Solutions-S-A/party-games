import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { HostActionFooter } from "../../components/HostActionFooter.tsx";
import { NumberStepper } from "../../components/NumberStepper.tsx";
import { PresetCategoryField } from "../../components/PresetCategoryField.tsx";
import type {
  ImpostorConfigSnapshot,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";

interface ImpostorConfigScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  onStartRound: () => void;
  onReturnToLobby: () => void;
}

function ImpostorScoringCard({
  config,
  maxRemainingCrew,
  isHost,
  onUpdateConfig,
}: {
  config: ImpostorConfigSnapshot;
  maxRemainingCrew: number;
  isHost: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}) {
  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Puntajes y victoria</h3>
      </div>

      <div className="stack-md">
        <NumberStepper
          id="pts-crew"
          label="Inocentes al descubrir al impostor"
          helper="Puntos para cada inocente que siga en pie."
          value={config.pointsNonImpostorWin}
          min={0}
          max={1000}
          step={5}
          disabled={!isHost}
          onChange={(val) => onUpdateConfig({ pointsNonImpostorWin: val })}
        />
        <NumberStepper
          id="pts-impostor"
          label="Impostor al ganar"
          helper="Puntos para el impostor si sobrevive hasta el final."
          value={config.pointsImpostorWin}
          min={0}
          max={1000}
          step={5}
          disabled={!isHost}
          onChange={(val) => onUpdateConfig({ pointsImpostorWin: val })}
        />
        <NumberStepper
          id="pts-steal"
          label="Impostor al robar el secreto"
          helper="Si lo descubren pero acierta el secreto en su último intento."
          value={config.pointsImpostorSteal}
          min={0}
          max={1000}
          step={5}
          disabled={!isHost}
          onChange={(val) => onUpdateConfig({ pointsImpostorSteal: val })}
        />
        <NumberStepper
          id="win-crew-threshold"
          label="Impostor gana al quedar ≤ inocentes"
          helper="Por defecto gana cuando solo queda 1 inocente."
          value={config.impostorWinRemainingCrew}
          min={1}
          max={maxRemainingCrew}
          step={1}
          disabled={!isHost}
          onChange={(val) => onUpdateConfig({ impostorWinRemainingCrew: val })}
        />
      </div>
    </Card>
  );
}

function ImpostorConfigFooter({
  isHost,
  connectedCount,
  onStartRound,
  onReturnToLobby,
}: {
  isHost: boolean;
  connectedCount: number;
  onStartRound: () => void;
  onReturnToLobby: () => void;
}) {
  return (
    <HostActionFooter
      isHost={isHost}
      waitingText="Esperando a que el anfitrión comience la ronda…"
    >
      <Button
        size="lg"
        block
        disabled={connectedCount < 3}
        onClick={onStartRound}
      >
        Comenzar ronda
      </Button>
      {connectedCount < 3 && (
        <p className="muted-text text-center">
          Se necesitan al menos 3 jugadores conectados para iniciar.
        </p>
      )}
      <Button variant="ghost" block onClick={onReturnToLobby}>
        Volver a la sala de espera
      </Button>
    </HostActionFooter>
  );
}

export function ImpostorConfigScreen({
  roomState,
  mySessionId,
  onUpdateConfig,
  onStartRound,
  onReturnToLobby,
}: ImpostorConfigScreenProps) {
  const isHost = roomState.hostSessionId === mySessionId;
  const { config, categories } = roomState.impostor;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const maxRemainingCrew = Math.max(1, Math.min(10, connectedCount - 2));

  return (
    <div className="stack-lg">
      <Card>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Impostor</span>
            <h2 className="card-title">Configuración de la partida</h2>
          </div>
          <span className="pill pill-primary">
            {formatCount(connectedCount, "listo", "listos")}
          </span>
        </div>

        <p className="muted-text">
          {isHost
            ? "Ajusta la categoría de respaldo y el puntaje antes de empezar la ronda."
            : "El anfitrión está ajustando las reglas de la ronda."}
        </p>

        <PresetCategoryField
          categories={categories}
          categoryId={config.presetCategoryId}
          presetMode={config.presetMode}
          editable={isHost}
          onChangeCategory={(presetCategoryId) =>
            onUpdateConfig({ presetCategoryId })
          }
          onChangeMode={(presetMode) => onUpdateConfig({ presetMode })}
        />
      </Card>

      <ImpostorScoringCard
        config={config}
        maxRemainingCrew={maxRemainingCrew}
        isHost={isHost}
        onUpdateConfig={onUpdateConfig}
      />

      <ImpostorConfigFooter
        isHost={isHost}
        connectedCount={connectedCount}
        onStartRound={onStartRound}
        onReturnToLobby={onReturnToLobby}
      />
    </div>
  );
}
