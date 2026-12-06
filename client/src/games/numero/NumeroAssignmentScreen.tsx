import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import { EntryPoolInput } from "../../components/EntryPoolInput.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import type {
  NumeroPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount } from "../../utils/pluralize.ts";
import { describeValues, formatNumber, nameOf, type SendGameAction } from "./numeroText.ts";
import { NumeroSpectatorBanner } from "./NumeroSpectatorBanner.tsx";
import { NumeroNumberForm } from "./NumeroNumberForm.tsx";
import { NumeroThemeBar } from "./NumeroThemeBar.tsx";

const MAX_QUESTIONS = 10;
const MAX_QUESTION_LENGTH = 120;
const MAX_QUESTION_WORDS = 30;

interface NumeroAssignmentScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: NumeroPrivateState | null;
  entryFeedback: string | null;
  onSendGameAction: SendGameAction;
}

function AssignNumberCard({
  roomState,
  privateState,
  onSubmitNumber,
}: {
  roomState: PartyRoomSnapshot;
  privateState: NumeroPrivateState | null;
  onSubmitNumber: (value: number) => void;
}) {
  const { minNumber, maxNumber, step } = roomState.numero.config;
  const target = privateState?.targetName;
  const submitted = privateState?.submitted === true;

  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">Fase 1 · Asignación</span>
          <h2 className="card-title">Elige un número para otro jugador</h2>
        </div>
      </div>
      {!privateState || !target ? (
        <p className="muted-text">Esperando tu asignación…</p>
      ) : (
        <>
          {submitted ? (
            <Banner variant="success">
              <span>
                Le asignaste el número{" "}
                <strong>{formatNumber(privateState.submittedNumber ?? 0)}</strong>{" "}
                a <strong>{target}</strong>. Espera a los demás.
              </span>
            </Banner>
          ) : (
            <p className="numero-target">
              Le toca el número a <strong>{target}</strong>
            </p>
          )}
          <p className="muted-text">
            {target} no lo verá; el resto sí. Debe ser un número{" "}
            {describeValues(minNumber, maxNumber, step)}.
            {submitted && " Puedes corregirlo hasta que todos terminen."}
          </p>
          <NumeroNumberForm
            key={privateState.submittedNumber ?? "none"}
            inputId="numero-assign-input"
            label={submitted ? `Corregir número para ${target}` : `Número para ${target}`}
            submitLabel={submitted ? "Corregir" : "Asignar"}
            min={minNumber}
            max={maxNumber}
            step={step}
            onSubmit={onSubmitNumber}
          />
        </>
      )}
    </Card>
  );
}

function AssignmentStatusCard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  const { numero, playersById } = roomState;
  const items: PlayerListItem[] = numero.playerIds.map((id) => {
    const connected = playersById[id]?.connected ?? false;
    const done = numero.submittedIds.includes(id);
    return {
      id,
      name: nameOf(roomState, id),
      statusDot: connected ? "online" : "offline",
      isMe: id === mySessionId,
      isDisconnected: !connected,
      badges: !connected
        ? [{ label: "Desconectado", tone: "danger" }]
        : done
          ? [{ label: "Listo", tone: "success" }]
          : [{ label: "Pendiente", tone: "amber" }],
    };
  });

  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Estado de los jugadores</h3>
        <span className="pill pill-muted">
          {formatCount(numero.totalQuestions, "pregunta", "preguntas")} en el pozo
        </span>
      </div>
      <PlayerList items={items} />
      <p className="muted-text text-center">
        La partida empieza cuando todos los jugadores conectados asignen su número.
      </p>
    </Card>
  );
}

export function NumeroAssignmentScreen({
  roomState,
  mySessionId,
  privateState,
  entryFeedback,
  onSendGameAction,
}: NumeroAssignmentScreenProps) {
  const { numero } = roomState;
  const isParticipant = numero.playerIds.includes(mySessionId);
  const myQuestions = privateState?.myQuestions ?? [];

  return (
    <div className="stack-lg">
      <NumeroThemeBar numero={numero} />
      {isParticipant ? (
        <>
          <AssignNumberCard
            roomState={roomState}
            privateState={privateState}
            onSubmitNumber={(number) => onSendGameAction("submit_number", { number })}
          />
          <Card>
            <h3 className="card-title">Preguntas sugeridas (opcional)</h3>
            <EntryPoolInput
              label="Pregunta para ayudar a quien adivina"
              inputId="numero-question-input"
              placeholder="Ej. ¿Es mayor que mi edad?"
              helpText="Separa varias con comas, punto y coma o saltos de línea. Se sugieren al azar al jugador en turno."
              entries={myQuestions}
              maxEntries={MAX_QUESTIONS}
              maxEntryLength={MAX_QUESTION_LENGTH}
              maxEntryWords={MAX_QUESTION_WORDS}
              entriesHeading="Tus preguntas"
              externalFeedback={entryFeedback}
              onSubmit={(text) => onSendGameAction("submit_questions", { text })}
              onRemove={(text) => onSendGameAction("remove_question", { text })}
            />
          </Card>
        </>
      ) : (
        <NumeroSpectatorBanner />
      )}
      <AssignmentStatusCard roomState={roomState} mySessionId={mySessionId} />
    </div>
  );
}
