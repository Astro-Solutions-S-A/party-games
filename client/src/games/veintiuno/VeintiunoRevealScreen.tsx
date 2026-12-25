import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import { TurnSpotlight } from "../../components/TurnSpotlight.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type {
  PartyRoomSnapshot,
  VeintiunoPrivateState,
  VeintiunoRevealSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { CardRow } from "./VeintiunoCards.tsx";
import {
  CollapsedBoard,
  OwnHandPeek,
  VeintiunoMatchBar,
  VeintiunoSpectatorBanner,
} from "./VeintiunoSharedCards.tsx";
import { isVeintiunoSpectator, signedPoints } from "./veintiunoText.ts";

function revealExplanation(reveal: VeintiunoRevealSnapshot): string {
  if (reveal.kind === "public_over") {
    return "Con 21 o más a la vista ya se había pasado: sin votación.";
  }
  if (reveal.kind === "safe") {
    return "Con 11 o menos a la vista no podía pasarse: sin votación.";
  }
  return `La mesa dijo: «${reveal.tableSaidOver ? "Se pasó" : "No se pasó"}».`;
}

function VotesCard({
  reveal,
  mySessionId,
}: {
  reveal: VeintiunoRevealSnapshot;
  mySessionId: string;
}) {
  return (
    <Card variant="subtle">
      <h3 className="card-title">Votos</h3>
      {reveal.votes.length === 0 ? (
        <p className="muted-text">Nadie votó.</p>
      ) : (
        <ul className="veintiuno-board">
          {reveal.votes.map((vote) => (
            <li
              key={vote.sessionId}
              className={`veintiuno-hand-row${vote.sessionId === mySessionId ? " is-me" : ""}`}
            >
              <div className="veintiuno-hand-head">
                <span className="player-name">{vote.name}</span>
                <span className={`badge badge-${vote.correct ? "success" : "danger"}`}>
                  {vote.correct ? "Acertó" : "Falló"} · {signedPoints(vote.points)}
                </span>
              </div>
              <span className="veintiuno-sum">
                Dijo: {vote.saidOver ? "Se pasó" : "No se pasó"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RevealSpotlight({
  roomState,
  isMe,
}: {
  roomState: PartyRoomSnapshot;
  isMe: boolean;
}) {
  const { lastReveal, hands } = roomState.veintiuno;
  const hand = hands.find((h) => h.sessionId === lastReveal.sessionId);
  return (
    <TurnSpotlight
      eyebrow={isMe ? "Tu mano revelada" : "Mano revelada"}
      title={lastReveal.name}
      badge={lastReveal.isOver ? "Se pasó" : "No se pasó"}
      badgeTone={lastReveal.isOver ? "danger" : "success"}
      ariaLabel="Mano revelada"
      hero={
        <>
          <CardRow cards={hand?.cards ?? []} hidden={lastReveal.hiddenCard} />
          <div className="veintiuno-outcome">
            <span>
              Total real <strong>{lastReveal.total}</strong>
            </span>
            <span>
              Mano <strong>{signedPoints(lastReveal.handPoints)} pts</strong>
            </span>
          </div>
        </>
      }
      actions={<p className="muted-text">{revealExplanation(lastReveal)}</p>}
    />
  );
}

export function VeintiunoRevealScreen({
  roomState,
  mySessionId,
  privateState,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: VeintiunoPrivateState | null;
}) {
  const game = roomState.veintiuno;
  const { lastReveal } = game;
  const clocks = useTurnClocks(game);
  const isSpectator = isVeintiunoSpectator(game, mySessionId, privateState);
  const seconds =
    clocks.startsInMs !== null ? Math.ceil(clocks.startsInMs / 1000) : null;
  const myVote = lastReveal.votes.find((v) => v.sessionId === mySessionId);

  return (
    <div className="stack-md veintiuno-reveal">
      <VeintiunoMatchBar
        game={game}
        badge={`Jugador ${game.resolutionIndex} de ${game.resolutionTotal}`}
      />
      {isSpectator && <VeintiunoSpectatorBanner />}
      {seconds !== null && (
        <Banner variant="info">
          <span>
            Continuamos en <strong>{formatCount(seconds, "segundo", "segundos")}</strong>…
          </span>
        </Banner>
      )}
      <RevealSpotlight
        roomState={roomState}
        isMe={lastReveal.sessionId === mySessionId}
      />
      <OwnHandPeek
        game={game}
        mySessionId={mySessionId}
        spotlightId={lastReveal.sessionId}
        privateState={privateState}
      />
      {lastReveal.kind === "voted" && (
        <VotesCard reveal={lastReveal} mySessionId={mySessionId} />
      )}
      <MyStatusLine
        status={isSpectator ? "Espectador" : "Revelación"}
        detail={
          myVote && myVote.points > 0
            ? `${signedPoints(myVote.points)} por tu voto ·`
            : undefined
        }
        points={roomState.playersById[mySessionId]?.score ?? 0}
      />
      <CollapsedBoard roomState={roomState} mySessionId={mySessionId} />
    </div>
  );
}
