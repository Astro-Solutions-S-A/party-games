export interface TurnTimerBarProps {
  remainingMs: number;
  totalSeconds: number;
  ariaLabel?: string;
  compact?: boolean;
}

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function TurnTimerBar({
  remainingMs,
  totalSeconds,
  ariaLabel = "Tiempo del turno",
  compact = false,
}: TurnTimerBarProps) {
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const ratio =
    totalSeconds > 0
      ? Math.max(0, Math.min(1, remainingMs / (totalSeconds * 1000)))
      : 0;
  const low = seconds <= 10;

  return (
    <div
      className={`turn-timer${compact ? " is-compact" : ""}`}
      role="timer"
      aria-label={ariaLabel}
    >
      <span className={`turn-timer-value${low ? " is-low" : ""}`}>
        {formatClock(remainingMs)}
      </span>
      <div className="turn-timer-track" aria-hidden="true">
        <div
          className={`turn-timer-fill${low ? " is-low" : ""}`}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}
