import { Banner } from "../../components/Banner.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import type { OndaStateSnapshot, PartyRoomSnapshot } from "../../net/types.ts";
import { nameOf } from "./ondaText.ts";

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

export function OndaCluePlayersList({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  const { onda, playersById } = roomState;
  const items: PlayerListItem[] = onda.playerIds.map((id) => {
    const connected = playersById[id]?.connected ?? false;
    const isClueGiver = id === onda.clueGiverSessionId;
    return {
      id,
      name: nameOf(roomState, id),
      statusDot: connected ? "online" : "offline",
      isMe: id === mySessionId,
      isCurrentTurn: isClueGiver,
      isDisconnected: !connected,
      badges: !connected
        ? [{ label: "Desconectado", tone: "danger" }]
        : isClueGiver
          ? [{ label: "Da la pista", tone: "amber" }]
          : [{ label: "Adivina", tone: "muted" }],
    };
  });

  return <PlayerList items={items} />;
}

export function OndaLockStatusList({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  const { onda, playersById } = roomState;
  const lockedSet = new Set(onda.lockedGuesserIds);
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

  return <PlayerList items={items} />;
}
