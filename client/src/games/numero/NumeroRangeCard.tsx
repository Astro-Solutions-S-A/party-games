import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import type { NumeroConfigSnapshot } from "../../net/types.ts";
import { parseIntegerInput } from "./numeroText.ts";

const BOUND_MIN = -1_000_000;
const BOUND_MAX = 10_000_000;
const MAX_SPAN = 10_000_000;

interface NumeroRangeCardProps {
  config: NumeroConfigSnapshot;
  editable: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

function validateRange(minRaw: string, maxRaw: string): string | null {
  const min = parseIntegerInput(minRaw);
  const max = parseIntegerInput(maxRaw);
  if (min === null || max === null) return "Escribe números enteros.";
  if (min < BOUND_MIN || max > BOUND_MAX) {
    return `Los límites van de ${BOUND_MIN.toLocaleString("es-CR")} a ${BOUND_MAX.toLocaleString("es-CR")}.`;
  }
  if (min >= max) return "El mínimo debe ser menor que el máximo.";
  if (max - min > MAX_SPAN) return "El rango es demasiado grande.";
  return null;
}

function RangeInput({
  id,
  label,
  value,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input input-number"
        type="text"
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function RangeForm({ config, editable, onUpdateConfig }: NumeroRangeCardProps) {
  const [minText, setMinText] = useState(String(config.minNumber));
  const [maxText, setMaxText] = useState(String(config.maxNumber));
  const [attempted, setAttempted] = useState(false);
  const error = validateRange(minText, maxText);
  const unchanged =
    minText === String(config.minNumber) && maxText === String(config.maxNumber);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (error || unchanged) return;
    onUpdateConfig({
      minNumber: Number.parseInt(minText, 10),
      maxNumber: Number.parseInt(maxText, 10),
    });
  };

  return (
    <form className="stack-md" onSubmit={handleSubmit} noValidate>
      <div className="numero-range-fields">
        <RangeInput id="numero-min" label="Mínimo" value={minText} disabled={!editable} onChange={setMinText} />
        <RangeInput id="numero-max" label="Máximo" value={maxText} disabled={!editable} onChange={setMaxText} />
      </div>
      {error && (attempted || !unchanged) && (
        <span className="field-error" role="alert">{error}</span>
      )}
      {editable && (
        <Button type="submit" variant="secondary" block disabled={unchanged || error !== null}>
          Aplicar rango
        </Button>
      )}
    </form>
  );
}

export function NumeroRangeCard(props: NumeroRangeCardProps) {
  const { config } = props;
  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Rango de números</h3>
      </div>
      <p className="muted-text">
        Al cambiar de tema se sugiere un rango; puedes ajustarlo aquí.
      </p>
      <RangeForm
        key={`${config.minNumber}:${config.maxNumber}`}
        {...props}
      />
    </Card>
  );
}
