import { Card } from "../../components/Card.tsx";
import { NumberStepper } from "../../components/NumberStepper.tsx";
import type { NumeroConfigSnapshot } from "../../net/types.ts";

interface NumeroRulesCardProps {
  config: NumeroConfigSnapshot;
  editable: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

export function NumeroRulesCard({
  config,
  editable,
  onUpdateConfig,
}: NumeroRulesCardProps) {
  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Puntos, tiempo y rondas</h3>
      </div>
      <div className="stack-md">
        <NumberStepper
          id="numero-pts-correct"
          label="Puntos por acertar"
          helper="Suma al adivinar tu número."
          value={config.pointsCorrect}
          min={1}
          max={1000}
          step={5}
          disabled={!editable}
          onChange={(pointsCorrect) => onUpdateConfig({ pointsCorrect })}
        />
        <NumberStepper
          id="numero-pts-wrong"
          label="Puntos que se restan por fallar"
          helper="Resta al fallar; el turno termina."
          value={config.pointsWrong}
          min={0}
          max={1000}
          step={5}
          disabled={!editable}
          onChange={(pointsWrong) => onUpdateConfig({ pointsWrong })}
        />
        <NumberStepper
          id="numero-turn-seconds"
          label="Segundos por turno"
          helper="Entre 10 y 300."
          value={config.turnSeconds}
          min={10}
          max={300}
          step={10}
          disabled={!editable}
          onChange={(turnSeconds) => onUpdateConfig({ turnSeconds })}
        />
        <NumberStepper
          id="numero-max-rounds"
          label="Máximo de rondas"
          helper="Rondas completas de turnos antes de terminar."
          value={config.maxRounds}
          min={1}
          max={20}
          step={1}
          disabled={!editable}
          onChange={(maxRounds) => onUpdateConfig({ maxRounds })}
        />
      </div>
    </Card>
  );
}
