import type { NumeroResultEntrySnapshot } from "../../net/types.ts";

function signed(value: number): string {
  return value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0";
}

/** Server-computed points breakdown of a player: base, turns-used bonus and penalties. */
export function NumeroPointsBreakdown({
  entry,
}: {
  entry: NumeroResultEntrySnapshot;
}) {
  return (
    <dl className="numero-breakdown" aria-label={`Puntos de ${entry.name}`}>
      <div>
        <dt>Base</dt>
        <dd>{signed(entry.basePoints)}</dd>
      </div>
      <div>
        <dt>{entry.roundGuessed > 0 ? `Bonus (ronda ${entry.roundGuessed})` : "Bonus"}</dt>
        <dd>{signed(entry.bonusPoints)}</dd>
      </div>
      <div>
        <dt>Fallos</dt>
        <dd>{signed(-entry.penaltyPoints)}</dd>
      </div>
      <div className="numero-breakdown-total">
        <dt>Partida</dt>
        <dd>{signed(entry.matchPoints)}</dd>
      </div>
    </dl>
  );
}
