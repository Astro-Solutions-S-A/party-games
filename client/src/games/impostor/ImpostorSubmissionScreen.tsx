import { useState, type FormEvent } from "react";
import { Banner } from "../../components/Banner.tsx";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import {
  PlayerList,
  type PlayerListItem,
} from "../../components/PlayerList.tsx";
import { PresetCategoryField } from "../../components/PresetCategoryField.tsx";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
} from "../../net/types.ts";

const MAX_ENTRIES_PER_PLAYER = 5;
const MAX_ENTRY_LENGTH = 80;

interface ImpostorSubmissionScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  privateState: ImpostorPrivateState | null;
  onSubmitEntry: (text: string) => void;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

function SubmissionEntryForm({
  myCount,
  onSubmitEntry,
}: {
  myCount: number;
  onSubmitEntry: (text: string) => void;
}) {
  const [entryText, setEntryText] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const reachedMax = myCount >= MAX_ENTRIES_PER_PLAYER;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = entryText.trim();
    if (!trimmed) {
      setLocalError("Escribe una palabra o frase antes de enviar.");
      return;
    }
    if (trimmed.length > MAX_ENTRY_LENGTH) {
      setLocalError(`Máximo ${MAX_ENTRY_LENGTH} caracteres.`);
      return;
    }
    setLocalError(null);
    onSubmitEntry(trimmed);
    setEntryText("");
  };

  return (
    <form className="stack-md" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="secret-entry-input">
          Tu palabra o frase ({myCount}/{MAX_ENTRIES_PER_PLAYER})
        </label>
        <div className="input-row">
          <input
            id="secret-entry-input"
            className="input"
            type="text"
            placeholder="Ej. Aeropuerto, Pizza, Harry Potter…"
            maxLength={MAX_ENTRY_LENGTH}
            value={entryText}
            disabled={reachedMax}
            onChange={(event) => {
              setEntryText(event.target.value);
              if (localError) setLocalError(null);
            }}
          />
          <Button
            type="submit"
            disabled={reachedMax || entryText.trim().length === 0}
          >
            Enviar
          </Button>
        </div>
        {localError && <span className="field-error">{localError}</span>}
        {myCount >= 1 && !reachedMax && (
          <span className="field-helper text-success">
            ¡Ya cumpliste el mínimo! Puedes enviar más palabras mientras esperas
            a los demás.
          </span>
        )}
        {reachedMax && (
          <span className="field-helper">
            Ya enviaste el máximo de {MAX_ENTRIES_PER_PLAYER} palabras en esta
            ronda.
          </span>
        )}
      </div>
    </form>
  );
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
          {impostor.totalPoolEntries}{" "}
          {impostor.totalPoolEntries === 1 ? "palabra" : "palabras"} en el pozo
        </span>
      </div>
      <PlayerList items={items} />
      <p className="muted-text text-center">
        La ronda empezará automáticamente cuando todos los jugadores conectados
        envíen al menos 1 palabra.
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
  onSubmitEntry,
  onUpdateConfig,
}: ImpostorSubmissionScreenProps) {
  const { impostor, playersById, hostSessionId } = roomState;
  const isHost = hostSessionId === mySessionId;
  const isParticipant = impostor.roundPlayerIds.includes(mySessionId);
  const myCount = impostor.submittedCounts[mySessionId] ?? 0;
  const myEntries = privateState?.myEntries ?? [];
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
            <span className="section-eyebrow">Fase 1 · Palabras secretas</span>
            <h2 className="card-title">Aporta al pozo secreto</h2>
          </div>
          <span className="pill pill-primary">
            {readyCount}/{connectedRoundIds.length} listos
          </span>
        </div>

        <p className="muted-text">
          Cada jugador debe enviar al menos 1 palabra o tema. El secreto se
          sorteará excluyendo las palabras que envió el impostor.
        </p>

        {isParticipant ? (
          <SubmissionEntryForm
            myCount={myCount}
            onSubmitEntry={onSubmitEntry}
          />
        ) : (
          <Banner variant="info">
            <span>No participas en esta ronda. Espera a la siguiente.</span>
          </Banner>
        )}

        {myEntries.length > 0 && (
          <div className="stack-xs">
            <span className="section-eyebrow">Tus palabras enviadas</span>
            <div className="chip-list">
              {myEntries.map((word) => (
                <span key={word} className="chip">
                  {word}
                </span>
              ))}
            </div>
          </div>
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
