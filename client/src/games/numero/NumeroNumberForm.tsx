import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button.tsx";
import { isInRange, formatNumber, parseIntegerInput } from "./numeroText.ts";

interface NumeroNumberFormProps {
  inputId: string;
  label: string;
  submitLabel: string;
  min: number;
  max: number;
  disabled?: boolean;
  onSubmit: (value: number) => void;
}

/** Integer input validated against the configured range; used for assigning and guessing. */
export function NumeroNumberForm({
  inputId,
  label,
  submitLabel,
  min,
  max,
  disabled = false,
  onSubmit,
}: NumeroNumberFormProps) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = parseIntegerInput(text);
    if (value === null || !isInRange(value, min, max)) {
      setError(`Escribe un entero entre ${formatNumber(min)} y ${formatNumber(max)}.`);
      return;
    }
    setError(null);
    setText("");
    onSubmit(value);
  };

  return (
    <form className="field" onSubmit={handleSubmit} noValidate>
      <label className="field-label" htmlFor={inputId}>
        {label}
      </label>
      <div className="input-row">
        <input
          id={inputId}
          className="input input-number"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          disabled={disabled}
          onChange={(event) => {
            setText(event.target.value);
            if (error) setError(null);
          }}
        />
        <Button type="submit" disabled={disabled || text.trim().length === 0}>
          {submitLabel}
        </Button>
      </div>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </form>
  );
}
