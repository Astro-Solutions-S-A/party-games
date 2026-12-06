import { Card } from "../../components/Card.tsx";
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
  const isSpectator = !numero.playerIds.includes(mySessionId);

  return (
    <Card aria-label="Números de los demás">
      <div className="card-header">
        <h3 className="card-title">Números de los demás</h3>
        <span className="pill pill-muted">
          {isSpectator ? "Espectador" : "Tú no ves el tuyo"}
        </span>
      </div>
      {!privateState ? (
        <p className="muted-text">Cargando números…</p>
      ) : (
        <ul className="numero-number-list">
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
      )}
    </Card>
  );
}
