import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button.tsx";
import type { NumeroConfigSnapshot } from "../../net/types.ts";
import { parseIntegerInput } from "./numeroText.ts";

const BOUND_MIN = -1_000_000;
const BOUND_MAX = 10_000_000;
const MAX_SPAN = 10_000_000;

interface NumeroRangeFormProps {
  config: NumeroConfigSnapshot;
  editable: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

interface RangeDraft {
  min: number;
  max: number;
  step: number;
}

function parseDraft(minRaw: string, maxRaw: string, stepRaw: string): RangeDraft | string {
  const min = parseIntegerInput(minRaw);
  const max = parseIntegerInput(maxRaw);
  const step = parseIntegerInput(stepRaw);
  if (min === null || max === null || step === null) return "Escribe números enteros.";
  if (min < BOUND_MIN || max > BOUND_MAX) {
    return `Los límites van de ${BOUND_MIN.toLocaleString("es-CR")} a ${BOUND_MAX.toLocaleString("es-CR")}.`;
  }
  if (min >= max) return "El mínimo debe ser menor que el máximo.";
  if (max - min > MAX_SPAN) return "El rango es demasiado grande.";
  if (step < 1) return "El paso debe ser un entero mayor o igual a 1.";
  if ((max - min) % step !== 0) {
    return "La diferencia entre el máximo y el mínimo debe ser divisible entre el paso.";
  }
  return { min, max, step };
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

/** Host-defined range and step (Personalizado theme). Sent atomically. */
export function NumeroRangeForm({ config, editable, onUpdateConfig }: NumeroRangeFormProps) {
  const [minText, setMinText] = useState(String(config.minNumber));
  const [maxText, setMaxText] = useState(String(config.maxNumber));
  const [stepText, setStepText] = useState(String(config.step));
  const draft = parseDraft(minText, maxText, stepText);
  const error = typeof draft === "string" ? draft : null;
  const unchanged =
    minText === String(config.minNumber) &&
    maxText === String(config.maxNumber) &&
    stepText === String(config.step);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (typeof draft === "string" || unchanged) return;
    onUpdateConfig({ minNumber: draft.min, maxNumber: draft.max, step: draft.step });
  };

  return (
    <form className="stack-md" onSubmit={handleSubmit} noValidate>
      <div className="numero-range-fields">
        <RangeInput id="numero-min" label="Mínimo" value={minText} disabled={!editable} onChange={setMinText} />
        <RangeInput id="numero-max" label="Máximo" value={maxText} disabled={!editable} onChange={setMaxText} />
      </div>
      <RangeInput id="numero-step" label="Paso (de cuánto en cuánto)" value={stepText} disabled={!editable} onChange={setStepText} />
      {error && !unchanged && (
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
