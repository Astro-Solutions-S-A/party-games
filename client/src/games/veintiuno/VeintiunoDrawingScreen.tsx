import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { MyStatusLine } from "../../components/MyStatusLine.tsx";
import { TurnTimerBar } from "../../components/TurnTimerBar.tsx";
import { useTurnClocks } from "../../hooks/useTurnClocks.ts";
import type {
  PartyRoomSnapshot,
  VeintiunoHandSnapshot,
  VeintiunoPrivateState,
} from "../../net/types.ts";
import { CardRow } from "./VeintiunoCards.tsx";
import {
  LiveBoardCard,
  VeintiunoMatchBar,
  VeintiunoSpectatorBanner,
} from "./VeintiunoSharedCards.tsx";
import { isVeintiunoSpectator, type SendGameAction } from "./veintiunoText.ts";

function MyHandCard({
  hand,
  privateState,
}: {
  hand: VeintiunoHandSnapshot;
  privateState: VeintiunoPrivateState | null;
}) {
  return (
    <Card aria-label="Tu mano">
      <div className="card-header">
        <h2 className="card-title">Tu mano</h2>
        <span className="veintiuno-total">
          Total real <strong>{privateState?.total ?? "…"}</strong>
        </span>
      </div>
      <CardRow
        cards={hand.cards}
        hidden={privateState?.hiddenCard}
        hiddenNote="Solo tú"
      />
      <span className="veintiuno-sum">
        Los demás ven <strong>{hand.visibleSum}</strong> (ases como 1)
      </span>
    </Card>
  );
}

/** What the viewer sees when tapping 'Otra'; the server drops anything out of date. */
interface DrawRequest extends Record<string, unknown> {
  roundNumber: number;
  currentRound: number;
  cardCount: number;
}

function DrawActions({
  request,
  stood,
  isOver,
  onSendGameAction,
}: {
  request: DrawRequest;
  stood: boolean;
  isOver: boolean;
  onSendGameAction: SendGameAction;
}) {
  if (stood) {
    return (
      <Banner variant="success">
        <span>Te plantaste. Cuenta las cartas de los demás.</span>
      </Banner>
    );
  }
  return (
    <>
      {isOver && (
        <Banner variant="danger">
          <span>Te pasaste de 21. Solo tú lo ves: pulsa «Me planto».</span>
        </Banner>
      )}
      <div className="button-row-2">
        <Button
          size="lg"
          disabled={isOver}
          onClick={() => onSendGameAction("draw_card", request)}
        >
          Otra
        </Button>
        <Button
          size="lg"
          variant="warning"
          onClick={() => onSendGameAction("stand")}
        >
          Me planto
        </Button>
      </div>
    </>
  );
}

export function VeintiunoDrawingScreen({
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
  const clocks = useTurnClocks(game);
  const isSpectator = isVeintiunoSpectator(game, mySessionId, privateState);
  const myHand = isSpectator
    ? undefined
    : game.hands.find((hand) => hand.sessionId === mySessionId);
  const timer = clocks.turnMs !== null && (
    <TurnTimerBar
      remainingMs={clocks.turnMs}
      totalSeconds={game.turnSecondsTotal}
      ariaLabel="Tiempo para pedir cartas"
      compact
    />
  );

  return (
    <div className="stack-md">
      <VeintiunoMatchBar game={game} badge={isSpectator ? "Espectador" : "A pedir"} />
      {isSpectator && <VeintiunoSpectatorBanner />}
      {isSpectator && timer}
      {myHand && <MyHandCard hand={myHand} privateState={privateState} />}
      {myHand && (
        <MyStatusLine
          status={myHand.stood ? "Plantado" : "Pidiendo"}
          tone={myHand.stood ? "success" : "amber"}
          points={roomState.playersById[mySessionId]?.score ?? 0}
        />
      )}
      <LiveBoardCard roomState={roomState} mySessionId={mySessionId} />
      {myHand && (
        <div className="veintiuno-actions" data-veintiuno-actions="">
          {timer}
          <DrawActions
            request={{
              roundNumber: roomState.roundNumber,
              currentRound: game.currentRound,
              cardCount: myHand.cards.length,
            }}
            stood={myHand.stood}
            isOver={privateState?.isOver ?? false}
            onSendGameAction={onSendGameAction}
          />
        </div>
      )}
    </div>
  );
}
