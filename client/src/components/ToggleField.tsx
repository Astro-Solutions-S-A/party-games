interface ToggleFieldProps {
  id: string;
  label: string;
  helper?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}

/** Labeled on/off switch (native checkbox, so it works with keyboard and screen readers). */
export function ToggleField({
  id,
  label,
  helper,
  checked,
  disabled,
  onChange,
}: ToggleFieldProps) {
  return (
    <div className="toggle-row">
      <div className="toggle-info">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {helper && <span className="field-helper">{helper}</span>}
      </div>
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="toggle-switch"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </div>
  );
}
