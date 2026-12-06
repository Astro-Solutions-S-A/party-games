import { Button } from "./Button.tsx";

interface NumberStepperProps {
  id: string;
  label: string;
  helper?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled: boolean;
  onChange: (nextValue: number) => void;
}

export function NumberStepper({
  id,
  label,
  helper,
  value,
  min,
  max,
  step = 5,
  disabled,
  onChange,
}: NumberStepperProps) {
  const clamp = (val: number) => Math.max(min, Math.min(max, val));

  return (
    <div className="stepper-row">
      <div className="stepper-info">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {helper && <span className="field-helper">{helper}</span>}
      </div>

      <div className="stepper-controls">
        <Button
          variant="secondary"
          size="icon"
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label={`Disminuir ${label}`}
        >
          −
        </Button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          className="input input-number"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const parsed = Number.parseInt(event.target.value, 10);
            if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
              onChange(parsed);
            }
          }}
        />
        <Button
          variant="secondary"
          size="icon"
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label={`Aumentar ${label}`}
        >
          +
        </Button>
      </div>
    </div>
  );
}
