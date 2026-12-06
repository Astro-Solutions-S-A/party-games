import { Card } from "../../components/Card.tsx";

interface NumeroTurnStartCardProps {
  isMyTurn: boolean;
  holderName: string;
  startsInMs: number;
}

/**
 * Shown to everyone while the guess result is on screen: the next turn (and its
 * timer) has not started yet, so no turn actions are offered.
 */
export function NumeroTurnStartCard({
  isMyTurn,
  holderName,
  startsInMs,
}: NumeroTurnStartCardProps) {
  const seconds = Math.ceil(startsInMs / 1000);
  return (
    <Card
      variant={isMyTurn ? "info" : "default"}
      aria-label="Próximo turno"
      aria-live="polite"
    >
      <div className="card-header">
        <h3 className="card-title">
          {isMyTurn ? "¡Sigues tú!" : `Sigue ${holderName}`}
        </h3>
        <span className="pill pill-primary">Empieza en {seconds} s</span>
      </div>
      <p className="muted-text">
        {isMyTurn
          ? "Tu turno empieza cuando termine el resultado. Prepara tu pregunta."
          : `El turno de ${holderName} empieza cuando termine el resultado.`}
      </p>
    </Card>
  );
}
