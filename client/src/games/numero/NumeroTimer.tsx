import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";

interface NumeroTimerProps {
  remainingMs: number;
  totalSeconds: number;
}

export function NumeroTimer({ remainingMs, totalSeconds }: NumeroTimerProps) {
  return (
    <TurnTimerBar
      remainingMs={remainingMs}
      totalSeconds={totalSeconds}
      ariaLabel="Tiempo del turno"
    />
  );
}
