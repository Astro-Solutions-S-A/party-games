import { Banner } from "../../components/Banner.tsx";
import { Card } from "../../components/Card.tsx";
import { EntryPoolInput } from "../../components/EntryPoolInput.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { PresetCategoryField } from "../../components/PresetCategoryField.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";
import { formatCount, pluralize } from "../../utils/pluralize.ts";

const MAX_ENTRIES_PER_PLAYER = 5;
const MAX_ENTRY_LENGTH = 40;
const MAX_ENTRY_WORDS = 4;

interface ImpostorSubmissionScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  entryFeedback?: string | null;
  onSubmitEntry: (text: string) => void;
  onRemoveEntry: (text: string) => void;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

function getSubmissionStatus(myCount: number): {
  message: string | null;
  tone: "muted" | "success";
} {
  if (myCount >= MAX_ENTRIES_PER_PLAYER) {
    return {
      message: `Ya enviaste el máximo de ${MAX_ENTRIES_PER_PLAYER} entradas en esta ronda. Puedes quitar alguna si quieres cambiarla.`,
      tone: "muted",
    };
  }
  if (myCount >= 1) {
    return {
      message:
        "¡Ya cumpliste el mínimo! Puedes agregar o quitar entradas mientras esperas a los demás.",
      tone: "success",
    };
  }
  return { message: null, tone: "muted" };
}

function SubmissionStatusCard({
  roomState,
  mySessionId,
}: {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
}) {
  const { impostor, playersById } = roomState;
  const items: PlayerListItem[] = impostor.roundPlayerIds.map((id) => {
    const player = playersById[id];
    const count = impostor.submittedCounts[id] ?? 0;
    const isConnected = player?.connected ?? false;
    const badge = !isConnected
      ? { label: "Desconectado", tone: "danger" as const }
      : count >= 1
        ? { label: `Listo (${count})`, tone: "success" as const }
        : { label: "Pendiente", tone: "amber" as const };

    return {
      id,
      name: player?.name ?? "Jugador",
      statusDot: isConnected ? "online" : "offline",
      isMe: id === mySessionId,
      isDisconnected: !isConnected,
      badges: [badge],
    };
  });

  return (
    <Card>
      <div className="card-header">
        <h3 className="card-title">Estado de los jugadores</h3>
        <span className="pill pill-muted">
          {formatCount(impostor.totalPoolEntries, "entrada", "entradas")} en el pozo
        </span>
      </div>
      <PlayerList items={items} />
      <p className="muted-text text-center">
        La ronda empezará automáticamente cuando todos los jugadores conectados
        envíen al menos 1 entrada.
      </p>
    </Card>
  );
}

function HostCategoryFallbackCard({
  roomState,
  onUpdateConfig,
}: {
  roomState: PartyRoomSnapshot;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}) {
  const { impostor } = roomState;
  return (
    <Card variant="subtle">
      <div className="card-header">
        <h3 className="card-title">Categoría de respaldo</h3>
        <span className="badge badge-amber">Anfitrión</span>
      </div>
      <PresetCategoryField
        categories={impostor.categories}
        categoryId={impostor.config.presetCategoryId}
        presetMode={impostor.config.presetMode}
        editable
        selectId="submission-category-select"
        showLabels={false}
        showHelper={false}
        onChangeCategory={(presetCategoryId) =>
          onUpdateConfig({ presetCategoryId })
        }
        onChangeMode={(presetMode) => onUpdateConfig({ presetMode })}
      />
    </Card>
  );
}

export function ImpostorSubmissionScreen({
  roomState,
  mySessionId,
  privateState,
  entryFeedback = null,
  onSubmitEntry,
  onRemoveEntry,
  onUpdateConfig,
}: ImpostorSubmissionScreenProps) {
  const { impostor, playersById, hostSessionId } = roomState;
  const isHost = hostSessionId === mySessionId;
  const isParticipant = impostor.roundPlayerIds.includes(mySessionId);
  const myCount = impostor.submittedCounts[mySessionId] ?? 0;
  const myEntries = privateState?.myEntries ?? [];
  const status = getSubmissionStatus(myCount);
  const connectedRoundIds = impostor.roundPlayerIds.filter(
    (id) => playersById[id]?.connected,
  );
  const readyCount = connectedRoundIds.filter(
    (id) => (impostor.submittedCounts[id] ?? 0) >= 1,
  ).length;

  return (
    <div className="stack-lg">
      <Card>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Fase 1 · Entradas secretas</span>
            <h2 className="card-title">Aporta al pozo secreto</h2>
          </div>
          <span className="pill pill-primary">
            {readyCount}/{connectedRoundIds.length}{" "}
            {pluralize(connectedRoundIds.length, "listo", "listos")}
          </span>
        </div>

        <p className="muted-text">
          Cada jugador debe enviar al menos 1 palabra o frase corta. El secreto
          se sorteará excluyendo las entradas que envió el impostor.
        </p>

        {isParticipant ? (
          <EntryPoolInput
            label="Palabra o frase corta"
            inputId="secret-entry-input"
            placeholder="Ej. Aeropuerto"
            helpText="Una palabra o frase corta (máx. 40 caracteres y 4 palabras). Si separas con comas, cada una se agrega como entrada independiente."
            entries={myEntries}
            entryCount={myCount}
            maxEntries={MAX_ENTRIES_PER_PLAYER}
            maxEntryLength={MAX_ENTRY_LENGTH}
            maxEntryWords={MAX_ENTRY_WORDS}
            entriesHeading="Tus entradas enviadas"
            removeLabelPrefix="Quitar"
            statusMessage={status.message}
            statusTone={status.tone}
            externalFeedback={entryFeedback}
            onSubmit={onSubmitEntry}
            onRemove={onRemoveEntry}
          />
        ) : (
          <Banner variant="info">
            <span>No participas en esta ronda. Espera a la siguiente.</span>
          </Banner>
        )}
      </Card>

      <SubmissionStatusCard roomState={roomState} mySessionId={mySessionId} />

      {isHost && (
        <HostCategoryFallbackCard
          roomState={roomState}
          onUpdateConfig={onUpdateConfig}
        />
      )}
    </div>
  );
}
