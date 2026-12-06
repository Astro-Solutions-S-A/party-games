import type { NumeroPrivateState, NumeroSnapshot } from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { formatNumber } from "./numeroText.ts";

interface NumeroNumbersCardProps {
  numero: NumeroSnapshot;
  mySessionId: string;
  privateState: NumeroPrivateState | null;
  nameOf: (sessionId: string) => string;
}

/** Other players' numbers. The viewer's own number is never rendered. */
export function NumeroNumbersCard({
  numero,
  mySessionId,
  privateState,
  nameOf,
}: NumeroNumbersCardProps) {
  const numbers = (privateState?.numbers ?? []).filter(
    (entry) => entry.sessionId !== mySessionId,
  );
  const byId = new Map(numbers.map((entry) => [entry.sessionId, entry.number]));
  const retired = new Set(numero.retiredIds);

  if (!privateState) {
    return <p className="muted-text">Cargando números…</p>;
  }

  return (
    <ul className="numero-number-list" aria-label="Números de los demás">
      {numero.playerIds.map((id) => {
        const isMe = id === mySessionId;
        const value = byId.get(id);
        return (
          <li
            key={id}
            className={`numero-number-row${
              id === numero.currentTurnSessionId ? " is-current-turn" : ""
            }${isMe ? " is-me" : ""}`}
          >
            <div className="numero-number-who">
              <span className="player-name">{isMe ? "Tú" : nameOf(id)}</span>
              <div className="badge-row">
                {id === numero.currentTurnSessionId && (
                  <span className="badge badge-amber">En turno</span>
                )}
                {retired.has(id) && (
                  <span className="badge badge-success">Adivinó</span>
                )}
                <span className="badge badge-muted">
                  {formatCount(numero.attempts[id] ?? 0, "intento", "intentos")}
                </span>
              </div>
            </div>
            <strong className="numero-big-number">
              {isMe || value === undefined ? "?" : formatNumber(value)}
            </strong>
          </li>
        );
      })}
    </ul>
  );
}
