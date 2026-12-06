import type { NumeroSnapshot } from "../../net/types.ts";
import { formatRange, themeLabelOf } from "./numeroText.ts";

interface NumeroThemeBarProps {
  numero: NumeroSnapshot;
  extra?: string;
}

/** Theme label + range, rendered on every El número screen. */
export function NumeroThemeBar({ numero, extra }: NumeroThemeBarProps) {
  return (
    <div className="match-bar numero-theme-bar" aria-label="Tema de la partida">
      <div className="match-bar-main">
        <span className="section-eyebrow">Tema</span>
        <strong className="match-bar-title numero-theme-label">
          {themeLabelOf(numero)}
        </strong>
      </div>
      <div className="badge-row">
        <span className="pill pill-muted">{formatRange(numero)}</span>
        {extra && <span className="pill pill-primary">{extra}</span>}
      </div>
    </div>
  );
}
