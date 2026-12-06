import { Card } from "../../components/Card.tsx";
import type { NumeroSnapshot } from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { describeValues, formatNumber } from "./numeroText.ts";
import { NumeroRangeForm } from "./NumeroRangeForm.tsx";

interface NumeroRangeCardProps {
  numero: NumeroSnapshot;
  editable: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

export function NumeroRangeCard({ numero, editable, onUpdateConfig }: NumeroRangeCardProps) {
  const { config } = numero;
  const theme = numero.themes.find((item) => item.id === config.themeId);
  const fixed = theme?.fixedRange ?? true;

  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Rango y paso</h3>
        <span className="pill pill-primary" aria-label="Valores posibles">
          {formatCount(
            numero.possibleValues,
            "valor posible",
            "valores posibles",
            formatNumber(numero.possibleValues),
          )}
        </span>
      </div>
      {fixed ? (
        <>
          <p className="numero-target">
            Números {describeValues(config.minNumber, config.maxNumber, config.step)}
          </p>
          <p className="muted-text">
            Este tema tiene rango y paso fijos. Elige «Personalizado» para
            definirlos.
          </p>
        </>
      ) : (
        <>
          <p className="muted-text">
            Los números válidos van del mínimo al máximo, de paso en paso.
          </p>
          <NumeroRangeForm
            key={`${config.minNumber}:${config.maxNumber}:${config.step}`}
            config={config}
            editable={editable}
            onUpdateConfig={onUpdateConfig}
          />
        </>
      )}
    </Card>
  );
}
