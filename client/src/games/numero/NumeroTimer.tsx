interface NumeroTimerProps {
  remainingMs: number;
  totalSeconds: number;
}

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function NumeroTimer({ remainingMs, totalSeconds }: NumeroTimerProps) {
  const seconds = Math.ceil(remainingMs / 1000);
  const ratio = totalSeconds > 0 ? remainingMs / (totalSeconds * 1000) : 0;
  const low = seconds <= 10;

  return (
    <div className="numero-timer" role="timer" aria-label="Tiempo del turno">
      <span className={`numero-timer-value${low ? " is-low" : ""}`}>
        {formatClock(seconds)}
      </span>
      <div className="numero-timer-track" aria-hidden="true">
        <div
          className={`numero-timer-fill${low ? " is-low" : ""}`}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}
