import type { ReactNode } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import { TurnSpotlight } from "../../components/TurnSpotlight.tsx";
import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type {
  PartyRoomSnapshot,
  VeintiunoHandSnapshot,
  VeintiunoPrivateState,
  VeintiunoVote,
} from "../../net/types.ts";
import { CardRow } from "./VeintiunoCards.tsx";
import {
  CollapsedBoard,
  OwnHandPeek,
  VeintiunoMatchBar,
  VeintiunoSpectatorBanner,
} from "./VeintiunoSharedCards.tsx";
import { isVeintiunoSpectator, type SendGameAction } from "./veintiunoText.ts";

type Viewer = "judged" | "voter" | "spectator";

const VOTE_LABELS: Record<VeintiunoVote, string> = {
  over: "Se pasó",
  not_over: "No se pasó",
};

function VoteActions({
  viewer,
  myVote,
  onSendGameAction,
}: {
  viewer: Viewer;
  myVote: VeintiunoVote | null;
  onSendGameAction: SendGameAction;
}) {
  if (viewer === "spectator") {
    return <p className="muted-text">La mesa está votando en secreto.</p>;
  }
  if (viewer === "judged") {
    return (
      <p className="muted-text">
        Te están juzgando y no votas. Defiéndete en voz alta… o miente.
      </p>
    );
  }
  if (myVote) {
    return (
      <Banner variant="success">
        <span>
          Tu voto: <strong>{VOTE_LABELS[myVote]}</strong>. Esperando al resto.
        </span>
      </Banner>
    );
  }
  return (
    <div className="button-row-2">
      {(["over", "not_over"] as const).map((vote) => (
        <Button
          key={vote}
          size="lg"
          variant={vote === "over" ? "danger" : "primary"}
          onClick={() => onSendGameAction("cast_vote", { vote })}
        >
          {VOTE_LABELS[vote]}
        </Button>
      ))}
    </div>
  );
}

/** Public cards of the judged hand; the judged viewer also sees their secrets. */
function JudgedHero({
  hand,
  secret,
}: {
  hand: VeintiunoHandSnapshot;
  secret: VeintiunoPrivateState | null;
}) {
  return (
    <>
      <CardRow cards={hand.cards} hidden={secret?.hiddenCard} hiddenNote="Solo tú" />
      <span className="veintiuno-sum">
        Visible <strong>{hand.visibleSum}</strong>
      </span>
      {secret && (
        <Banner variant={secret.isOver ? "danger" : "info"}>
          <span>
            Tu total real: <strong>{secret.total ?? "…"}</strong>.{" "}
            {secret.isOver ? "Te pasaste de 21." : "No te pasaste."} Solo tú lo ves.
          </span>
        </Banner>
      )}
    </>
  );
}

function VoteMeta({ roomState }: { roomState: PartyRoomSnapshot }) {
  const game = roomState.veintiuno;
  const clocks = useTurnClocks(game);
  let timer: ReactNode = null;
  if (clocks.turnMs !== null) {
    timer = (
      <TurnTimerBar
        remainingMs={clocks.turnMs}
        totalSeconds={game.turnSecondsTotal}
        ariaLabel="Tiempo para votar"
        compact
      />
    );
  }
  return (
    <div className="spotlight-meta-row">
      {timer}
      <span className="pill pill-primary spotlight-progress-pill">
        {game.votesCast} de {game.eligibleVoterCount} votaron
      </span>
    </div>
  );
}

function voteStatus(viewer: Viewer, myVote: VeintiunoVote | null): string {
  if (viewer === "spectator") return "Espectador";
  if (viewer === "judged") return "Te juzgan";
  return myVote ? `Votaste: ${VOTE_LABELS[myVote]}` : "Sin votar";
}

export function VeintiunoVotingScreen({
  roomState,
  mySessionId,
  privateState,
  onSendGameAction,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: VeintiunoPrivateState | null;
  onSendGameAction: SendGameAction;
}) {
  const game = roomState.veintiuno;
  const hand = game.hands.find((h) => h.sessionId === game.judgedSessionId);
  let viewer: Viewer = "voter";
  if (isVeintiunoSpectator(game, mySessionId, privateState)) viewer = "spectator";
  else if (game.judgedSessionId === mySessionId) viewer = "judged";
  const myVote = privateState?.myVote ?? null;
  const name = hand?.name ?? "Jugador";

  return (
    <div className="stack-md">
      <VeintiunoMatchBar
        game={game}
        badge={`Jugador ${game.resolutionIndex} de ${game.resolutionTotal}`}
      />
      {viewer === "spectator" && <VeintiunoSpectatorBanner />}
      <TurnSpotlight
        eyebrow={viewer === "judged" ? "La mesa vota sobre ti" : "¿Se pasó de 21?"}
        title={viewer === "judged" ? "Es tu turno de defenderte" : name}
        isMyTurn={viewer === "judged" || (viewer === "voter" && !myVote)}
        meta={<VoteMeta roomState={roomState} />}
        hero={
          hand && (
            <JudgedHero
              hand={hand}
              secret={viewer === "judged" ? privateState : null}
            />
          )
        }
        actions={
          <VoteActions
            viewer={viewer}
            myVote={myVote}
            onSendGameAction={onSendGameAction}
          />
        }
      />
      {/* Below the spotlight, so it never pushes the vote buttons down. */}
      <OwnHandPeek
        game={game}
        mySessionId={mySessionId}
        spotlightId={game.judgedSessionId}
        privateState={privateState}
      />
      <MyStatusLine
        status={voteStatus(viewer, myVote)}
        points={roomState.playersById[mySessionId]?.score ?? 0}
      />
      <CollapsedBoard roomState={roomState} mySessionId={mySessionId} />
    </div>
  );
}
