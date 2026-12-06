import { useState, type FormEvent } from "react";
import type {
  ImpostorPrivateState,
  PartyRoomSnapshot,
  PresetMode,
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

export function ImpostorSubmissionScreen({
  roomState,
  mySessionId,
  privateState,
  onSubmitEntry,
  onUpdateConfig,
}: ImpostorSubmissionScreenProps) {
  const [entryText, setEntryText] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const { impostor, playersById, hostSessionId } = roomState;
  const isHost = hostSessionId === mySessionId;
  const isParticipant = impostor.roundPlayerIds.includes(mySessionId);
  const myCount = impostor.submittedCounts[mySessionId] ?? 0;
  const myEntries = privateState?.myEntries ?? [];
  const reachedMax = myCount >= MAX_ENTRIES_PER_PLAYER;

  const connectedRoundIds = impostor.roundPlayerIds.filter(
    (id) => playersById[id]?.connected,
  );
  const readyCount = connectedRoundIds.filter(
    (id) => (impostor.submittedCounts[id] ?? 0) >= 1,
  ).length;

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
    <div className="stack-lg">
      <section className="card">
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
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={reachedMax || entryText.trim().length === 0}
                >
                  Enviar
                </button>
              </div>
              {localError && <span className="field-error">{localError}</span>}
              {myCount >= 1 && !reachedMax && (
                <span className="field-helper text-success">
                  ¡Ya cumpliste el mínimo! Puedes enviar más palabras mientras
                  esperas a los demás.
                </span>
              )}
              {reachedMax && (
                <span className="field-helper">
                  Ya enviaste el máximo de {MAX_ENTRIES_PER_PLAYER} palabras en
                  esta ronda.
                </span>
              )}
            </div>
          </form>
        ) : (
          <div className="banner banner-info">
            <span>No participas en esta ronda. Espera a la siguiente.</span>
          </div>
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
      </section>

      <section className="card">
        <div className="card-header">
          <h3 className="card-title">Estado de los jugadores</h3>
          <span className="pill pill-muted">
            {impostor.totalPoolEntries}{" "}
            {impostor.totalPoolEntries === 1 ? "palabra" : "palabras"} en el pozo
          </span>
        </div>

        <ul className="player-list">
          {impostor.roundPlayerIds.map((id) => {
            const player = playersById[id];
            const count = impostor.submittedCounts[id] ?? 0;
            const isReady = count >= 1;
            const isConnected = player?.connected ?? false;
            return (
              <li
                key={id}
                className={`player-row${id === mySessionId ? " is-me" : ""}${
                  !isConnected ? " is-disconnected" : ""
                }`}
              >
                <div className="player-row-main">
                  <span
                    className={`status-dot${
                      isConnected ? " is-online" : " is-offline"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="player-name">
                    {player?.name ?? "Jugador"}
                  </span>
                </div>
                <div className="badge-row">
                  {!isConnected ? (
                    <span className="badge badge-danger">Desconectado</span>
                  ) : isReady ? (
                    <span className="badge badge-success">
                      Listo ({count})
                    </span>
                  ) : (
                    <span className="badge badge-amber">Pendiente</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <p className="muted-text text-center">
          La ronda empezará automáticamente cuando todos los jugadores
          conectados envíen al menos 1 palabra.
        </p>
      </section>

      {isHost && (
        <section className="card card-subtle">
          <div className="card-header">
            <h3 className="card-title">Categoría de respaldo</h3>
            <span className="badge badge-amber">Anfitrión</span>
          </div>
          <div className="stack-sm">
            <select
              className="input select"
              aria-label="Categoría predeterminada"
              value={impostor.config.presetCategoryId}
              onChange={(event) =>
                onUpdateConfig({ presetCategoryId: event.target.value })
              }
            >
              {impostor.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.entryCount} palabras)
                </option>
              ))}
            </select>
            <div className="segmented-control">
              <button
                type="button"
                className={`segmented-btn${
                  impostor.config.presetMode === "fallback" ? " is-active" : ""
                }`}
                onClick={() =>
                  onUpdateConfig({ presetMode: "fallback" satisfies PresetMode })
                }
              >
                Respaldo
              </button>
              <button
                type="button"
                className={`segmented-btn${
                  impostor.config.presetMode === "complement"
                    ? " is-active"
                    : ""
                }`}
                onClick={() =>
                  onUpdateConfig({
                    presetMode: "complement" satisfies PresetMode,
                  })
                }
              >
                Complemento
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
