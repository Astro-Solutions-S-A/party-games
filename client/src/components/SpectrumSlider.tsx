import { clampPercent } from "../utils/spectrum.ts";

export interface SpectrumSliderProps {
  leftLabel: string;
  rightLabel: string;
  value: number;
  onChange?: (value: number) => void;
  disabled?: boolean;
  readOnly?: boolean;
  target?: number | null;
  showValue?: boolean;
  valueLabel?: string;
  id?: string;
  ariaLabel?: string;
}

const SCORE_BANDS = [
  { radius: 25, className: "spectrum-band-1" },
  { radius: 15, className: "spectrum-band-2" },
  { radius: 8, className: "spectrum-band-3" },
  { radius: 3, className: "spectrum-band-4" },
] as const;

const SCALE_TICKS = [0, 25, 50, 75, 100] as const;

export function SpectrumEndpoints({
  leftLabel,
  rightLabel,
}: {
  leftLabel: string;
  rightLabel: string;
}) {
  return (
    <div className="spectrum-endpoints">
      <div className="spectrum-pole spectrum-pole-left">
        <span className="spectrum-pole-index">0</span>
        <strong className="spectrum-pole-label">{leftLabel}</strong>
      </div>
      <span className="spectrum-pole-arrow" aria-hidden="true">
        ↔
      </span>
      <div className="spectrum-pole spectrum-pole-right">
        <span className="spectrum-pole-index">100</span>
        <strong className="spectrum-pole-label">{rightLabel}</strong>
      </div>
    </div>
  );
}

export function SpectrumZonesOverlay({ target }: { target: number }) {
  const safeTarget = clampPercent(target);
  return (
    <>
      <div className="spectrum-zones-layer" aria-hidden="true">
        {SCORE_BANDS.map(({ radius, className }) => {
          const start = Math.max(0, safeTarget - radius);
          const end = Math.min(100, safeTarget + radius);
          return (
            <span
              key={radius}
              className={`spectrum-band ${className}`}
              style={{ left: `${start}%`, width: `${Math.max(0, end - start)}%` }}
            />
          );
        })}
      </div>
      <span
        className="spectrum-target-line"
        style={{ left: `${safeTarget}%` }}
        aria-hidden="true"
      />
    </>
  );
}

export function SpectrumScaleTicks() {
  return (
    <div className="spectrum-ticks" aria-hidden="true">
      {SCALE_TICKS.map((tick) => (
        <span key={tick}>{tick}</span>
      ))}
    </div>
  );
}

export function SpectrumSlider({
  leftLabel,
  rightLabel,
  value,
  onChange,
  disabled = false,
  readOnly = false,
  target = null,
  showValue = true,
  valueLabel = "Tu posición",
  id = "onda-spectrum-slider",
  ariaLabel,
}: SpectrumSliderProps) {
  const safeValue = clampPercent(value);
  const label = ariaLabel ?? `Posición entre ${leftLabel} y ${rightLabel}`;
  const valueText = `${safeValue} de 100 (${leftLabel} a ${rightLabel})`;

  return (
    <div className={`spectrum-slider${disabled ? " is-disabled" : ""}`}>
      {showValue && (
        <div className="spectrum-value-row">
          <span className="field-label">{valueLabel}</span>
          <span className="pill pill-primary spectrum-value-pill">
            {safeValue} / 100
          </span>
        </div>
      )}

      <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />

      <div className="spectrum-track-wrap">
        <div className="spectrum-track">
          {target !== null && target >= 0 && (
            <SpectrumZonesOverlay target={target} />
          )}
          {readOnly && (
            <span
              className="spectrum-readonly-pin"
              style={{ left: `${safeValue}%` }}
              aria-hidden="true"
            />
          )}
        </div>

        {!readOnly && (
          <input
            id={id}
            type="range"
            className="spectrum-range"
            min={0}
            max={100}
            step={1}
            value={safeValue}
            disabled={disabled}
            aria-label={label}
            aria-valuetext={valueText}
            onChange={(event) => onChange?.(Number(event.target.value))}
          />
        )}
      </div>

      <SpectrumScaleTicks />
    </div>
  );
}
