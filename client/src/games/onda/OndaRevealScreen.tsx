import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import { SpectrumRevealScale } from "../../components/SpectrumRevealScale.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type { OndaPrivateState, PartyRoomSnapshot } from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { isOndaSpectator } from "./ondaText.ts";
import { OndaMatchBar, OndaSpectatorBanner } from "./OndaSharedCards.tsx";

interface OndaRevealScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: OndaPrivateState | null;
}

export function OndaRevealScreen({
  roomState,
  mySessionId,
  privateState,
}: OndaRevealScreenProps) {
  const { onda } = roomState;
  const { lastReveal } = onda;
  const clocks = useTurnClocks(onda);
  const isSpectator = isOndaSpectator(onda, mySessionId, privateState);
  const countdownSeconds =
    clocks.startsInMs !== null ? Math.ceil(clocks.startsInMs / 1000) : null;
  const isClueGiver = lastReveal.clueGiverSessionId === mySessionId;
  const clueGiverPtsLabel =
    lastReveal.clueGiverPoints > 0
      ? `+${formatCount(lastReveal.clueGiverPoints, "punto", "puntos")}`
      : formatCount(0, "punto", "puntos");

  return (
    <div className="stack-lg">
      <OndaMatchBar onda={onda} badge="Revelación" />

      {isSpectator && <OndaSpectatorBanner />}

      {countdownSeconds !== null && (
        <Banner variant="info" ariaLive="polite">
          <span>
            Siguiente turno en <strong>{countdownSeconds} s</strong>…
          </span>
        </Banner>
      )}

      <Card>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Resultado del turno</span>
            <h2 className="card-title">¡Objetivo revelado!</h2>
          </div>
        </div>

        <SpectrumRevealScale
          leftLabel={lastReveal.spectrumLeft || onda.spectrumLeft}
          rightLabel={lastReveal.spectrumRight || onda.spectrumRight}
          target={Math.max(0, lastReveal.target)}
          guesses={lastReveal.guesses}
          mySessionId={mySessionId}
        />
      </Card>

      <Card variant="subtle">
        <div className="card-header">
          <div className="onda-reveal-who">
            <h3 className="card-title">Dador de pista</h3>
            {isClueGiver && <span className="badge badge-primary">Tú</span>}
          </div>
          <span
            className={`badge ${lastReveal.clueGiverPoints > 0 ? "badge-success" : "badge-muted"}`}
          >
            {clueGiverPtsLabel}
          </span>
        </div>
        <p className="muted-text">
          <strong>{lastReveal.clueGiverName || "Jugador"}</strong> obtiene el
          promedio redondeado de los puntos del grupo en este turno.
        </p>
      </Card>
    </div>
  );
}
