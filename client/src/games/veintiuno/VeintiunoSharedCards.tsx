import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import { CollapsiblePlayerList } from "../../components/CollapsiblePlayerList.tsx";
import type {
  PartyRoomSnapshot,
  VeintiunoHandSnapshot,
  VeintiunoStateSnapshot,
} from "../../net/types.ts";
import { CardRow } from "./VeintiunoCards.tsx";

export function VeintiunoMatchBar({
  game,
  badge,
}: {
  game: VeintiunoStateSnapshot;
  badge?: string;
}) {
  return (
    <div className="match-bar">
      <div className="match-bar-main">
        <span className="section-eyebrow">21 Mentiroso</span>
        <strong className="match-bar-title">
          {game.totalRounds > 0
            ? `Ronda ${game.currentRound}/${game.totalRounds}`
            : "Configuración"}
        </strong>
      </div>
      <div className="badge-row">
        {badge && <span className="pill pill-primary">{badge}</span>}
      </div>
    </div>
  );
}

export function VeintiunoSpectatorBanner() {
  return (
    <Banner variant="info">
      <span>
        <strong>Espectador:</strong> entraste con la partida en curso. Puedes
        mirar, pero no pides cartas ni votas. Juegas desde la próxima partida.
      </span>
    </Banner>
  );
}

function HandBoardRow({
  hand,
  isMe,
  connected,
}: {
  hand: VeintiunoHandSnapshot;
  isMe: boolean;
  connected: boolean;
}) {
  return (
    <li className={`veintiuno-hand-row${isMe ? " is-me" : ""}`}>
      <div className="veintiuno-hand-head">
        <span className="player-name">{hand.name}</span>
        <div className="badge-row">
          {isMe && <span className="badge badge-primary">Tú</span>}
          {!connected && <span className="badge badge-muted">Sin conexión</span>}
          <span className={`badge badge-${hand.stood ? "success" : "amber"}`}>
            {hand.stood ? "Plantado" : "Pidiendo"}
          </span>
        </div>
      </div>
      <div className="veintiuno-hand-body">
        <CardRow cards={hand.cards} />
        <span className="veintiuno-sum">
          Visible <strong>{hand.visibleSum}</strong>
        </span>
      </div>
    </li>
  );
}

/** Public face of every participant's hand: nothing beyond what the state sends. */
export function HandBoard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  return (
    <ul className="veintiuno-board" data-veintiuno-board="">
      {roomState.veintiuno.hands.map((hand) => (
        <HandBoardRow
          key={hand.sessionId}
          hand={hand}
          isMe={hand.sessionId === mySessionId}
          connected={roomState.playersById[hand.sessionId]?.connected ?? false}
        />
      ))}
    </ul>
  );
}

export function LiveBoardCard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  return (
    <Card aria-label="La mesa">
      <h3 className="card-title">La mesa</h3>
      <HandBoard roomState={roomState} mySessionId={mySessionId} />
    </Card>
  );
}

export function CollapsedBoard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  return (
    <CollapsiblePlayerList
      count={roomState.veintiuno.hands.length}
      persistKey={`${roomState.roomCode}:veintiuno:${roomState.roundNumber}`}
    >
      <HandBoard roomState={roomState} mySessionId={mySessionId} />
    </CollapsiblePlayerList>
  );
}
