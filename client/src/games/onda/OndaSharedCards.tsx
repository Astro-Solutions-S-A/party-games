import type { ReactNode } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { SpectrumEndpoints } from "../../components/SpectrumSlider.tsx";
import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";
import type { OndaStateSnapshot, PartyRoomSnapshot } from "../../net/types.ts";
import { countConnectedLocked, nameOf } from "./ondaText.ts";

export function OndaMatchBar({
  onda,
  badge,
}: {
  onda: OndaStateSnapshot;
  badge?: string;
}) {
  return (
    <div className="match-bar onda-match-bar">
      <div className="match-bar-main">
        <span className="section-eyebrow">La Onda</span>
        <strong className="match-bar-title">
          {onda.totalRounds > 0
            ? `Ronda ${onda.currentRound}/${onda.totalRounds}`
            : "Configuración"}
        </strong>
      </div>
      <div className="badge-row">
        {badge && <span className="pill pill-primary">{badge}</span>}
      </div>
    </div>
  );
}

export function OndaSpectatorBanner() {
  return (
    <Banner variant="info">
      <span>
        <strong>Espectador:</strong> entraste con la partida en curso. Puedes
        ver el espectro y el progreso, pero no das pistas ni fijas posición.
        Juegas desde la próxima partida.
      </span>
    </Banner>
  );
}

export function OndaGraceBanner({
  playerName,
  graceMs,
}: {
  playerName: string;
  graceMs: number;
}) {
  const seconds = Math.ceil(graceMs / 1000);
  return (
    <Banner variant="warning" ariaLive="polite">
      <span>
        {playerName} se desconectó. Esperando {seconds} s a que regrese; si no
        vuelve, se pasará al siguiente turno.
      </span>
    </Banner>
  );
}

export function OndaTurnTimer({
  remainingMs,
  totalSeconds,
  label = "Tiempo para adivinar",
  pill,
  pillTone = "primary",
  helperText,
}: {
  remainingMs: number;
  totalSeconds: number;
  label?: string;
  pill?: string;
  pillTone?: "primary" | "amber" | "muted";
  helperText?: string;
}) {
  return (
    <Card>
      <div className="card-header">
        <span className="section-eyebrow">{label}</span>
        {pill && <span className={`pill pill-${pillTone}`}>{pill}</span>}
      </div>
      <TurnTimerBar
        remainingMs={remainingMs}
        totalSeconds={totalSeconds}
        ariaLabel={label}
      />
      {helperText && <p className="field-helper">{helperText}</p>}
    </Card>
  );
}

export function OndaSpectrumStatusCard({
  eyebrow,
  title,
  pill,
  leftLabel,
  rightLabel,
  children,
}: {
  eyebrow: string;
  title: string;
  pill?: string;
  leftLabel: string;
  rightLabel: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">{eyebrow}</span>
          <h2 className="card-title">{title}</h2>
        </div>
        {pill && <span className="pill pill-amber">{pill}</span>}
      </div>
      <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />
      {children}
    </Card>
  );
}

export function OndaLockStatusCard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  const { onda, playersById } = roomState;
  const lockedSet = new Set(onda.lockedGuesserIds);
  const lockedConnectedCount = countConnectedLocked(roomState);
  const guesserIds = onda.playerIds.filter(
    (id) => id !== onda.clueGiverSessionId,
  );

  const items: PlayerListItem[] = guesserIds.map((id) => {
    const connected = playersById[id]?.connected ?? false;
    const locked = lockedSet.has(id);
    return {
      id,
      name: nameOf(roomState, id),
      statusDot: connected ? "online" : "offline",
      isMe: id === mySessionId,
      isDisconnected: !connected,
      badges: !connected
        ? [{ label: "Desconectado", tone: "danger" }]
        : locked
          ? [{ label: "Fijado", tone: "success" }]
          : [{ label: "Pensando…", tone: "amber" }],
    };
  });

  return (
    <Card variant="subtle">
      <div className="card-header">
        <h3 className="card-title">Estado de respuestas</h3>
        <span className="pill pill-muted">
          {lockedConnectedCount} de {onda.eligibleGuesserCount} fijaron
        </span>
      </div>
      <PlayerList items={items} />
    </Card>
  );
}
