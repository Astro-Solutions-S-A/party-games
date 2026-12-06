import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";

interface NumeroTimerProps {
  remainingMs: number;
  totalSeconds: number;
  compact?: boolean;
}

export function NumeroTimer({
  remainingMs,
  totalSeconds,
  compact = false,
}: NumeroTimerProps) {
  return (
    <TurnTimerBar
      remainingMs={remainingMs}
      totalSeconds={totalSeconds}
      ariaLabel="Tiempo del turno"
      compact={compact}
    />
  );
}
