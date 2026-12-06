import type { PartyRoomSnapshot, PresetMode } from "../../net/types.ts";

interface ImpostorConfigScreenProps {
  roomState: PartyRoomSnapshot;
  mySessionId: string;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  onStartRound: () => void;
  onReturnToLobby: () => void;
}

interface NumberStepperProps {
  id: string;
  label: string;
  helper?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled: boolean;
  onChange: (nextValue: number) => void;
}

function NumberStepper({
  id,
  label,
  helper,
  value,
  min,
  max,
  step = 5,
  disabled,
  onChange,
}: NumberStepperProps) {
  const clamp = (val: number) => Math.max(min, Math.min(max, val));

  return (
    <div className="stepper-row">
      <div className="stepper-info">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {helper && <span className="field-helper">{helper}</span>}
      </div>

      <div className="stepper-controls">
        <button
          type="button"
          className="btn btn-secondary btn-icon"
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label={`Disminuir ${label}`}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          className="input input-number"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const parsed = Number.parseInt(event.target.value, 10);
            if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
              onChange(parsed);
            }
          }}
        />
        <button
          type="button"
          className="btn btn-secondary btn-icon"
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label={`Aumentar ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function ImpostorConfigScreen({
  roomState,
  mySessionId,
  onUpdateConfig,
  onStartRound,
  onReturnToLobby,
}: ImpostorConfigScreenProps) {
  const isHost = roomState.hostSessionId === mySessionId;
  const { config, categories } = roomState.impostor;
  const connectedCount = roomState.players.filter((p) => p.connected).length;
  const maxRemainingCrew = Math.max(1, Math.min(10, connectedCount - 2));
  const selectedCategory = categories.find(
    (cat) => cat.id === config.presetCategoryId,
  );

  const setPresetMode = (mode: PresetMode) => {
    if (!isHost || config.presetMode === mode) return;
    onUpdateConfig({ presetMode: mode });
  };

  return (
    <div className="stack-lg">
      <section className="card">
        <div className="card-header">
          <div>
            <span className="section-eyebrow">Impostor</span>
            <h2 className="card-title">Configuración de la partida</h2>
          </div>
          <span className="pill pill-primary">{connectedCount} listos</span>
        </div>

        <p className="muted-text">
          {isHost
            ? "Ajusta la categoría de respaldo y el puntaje antes de empezar la ronda."
            : "El anfitrión está ajustando las reglas de la ronda."}
        </p>

        <div className="stack-md">
          <div className="field">
            <label className="field-label" htmlFor="preset-category-select">
              Categoría predeterminada
            </label>
            {isHost ? (
              <select
                id="preset-category-select"
                className="input select"
                value={config.presetCategoryId}
                onChange={(event) =>
                  onUpdateConfig({ presetCategoryId: event.target.value })
                }
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.entryCount} palabras)
                  </option>
                ))}
              </select>
            ) : (
              <div className="readonly-value">
                {selectedCategory
                  ? `${selectedCategory.name} (${selectedCategory.entryCount} palabras)`
                  : "Predeterminada"}
              </div>
            )}
          </div>

          <div className="field">
            <span className="field-label">Uso de la categoría</span>
            <div className="segmented-control">
              <button
                type="button"
                className={`segmented-btn${
                  config.presetMode === "fallback" ? " is-active" : ""
                }`}
                disabled={!isHost}
                onClick={() => setPresetMode("fallback")}
              >
                Respaldo
              </button>
              <button
                type="button"
                className={`segmented-btn${
                  config.presetMode === "complement" ? " is-active" : ""
                }`}
                disabled={!isHost}
                onClick={() => setPresetMode("complement")}
              >
                Complemento
              </button>
            </div>
            <span className="field-helper">
              {config.presetMode === "fallback"
                ? "Usa palabras de los jugadores y recurre a la categoría solo si hace falta."
                : "Mezcla las palabras de los jugadores con las de la categoría elegida."}
            </span>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <h3 className="card-title">Puntajes y victoria</h3>
        </div>

        <div className="stack-md">
          <NumberStepper
            id="pts-crew"
            label="Inocentes al descubrir al impostor"
            helper="Puntos para cada inocente que siga en pie."
            value={config.pointsNonImpostorWin}
            min={0}
            max={1000}
            step={5}
            disabled={!isHost}
            onChange={(val) => onUpdateConfig({ pointsNonImpostorWin: val })}
          />

          <NumberStepper
            id="pts-impostor"
            label="Impostor al ganar"
            helper="Puntos para el impostor si sobrevive hasta el final."
            value={config.pointsImpostorWin}
            min={0}
            max={1000}
            step={5}
            disabled={!isHost}
            onChange={(val) => onUpdateConfig({ pointsImpostorWin: val })}
          />

          <NumberStepper
            id="pts-steal"
            label="Impostor al robar el secreto"
            helper="Si lo descubren pero acierta el secreto en su último intento."
            value={config.pointsImpostorSteal}
            min={0}
            max={1000}
            step={5}
            disabled={!isHost}
            onChange={(val) => onUpdateConfig({ pointsImpostorSteal: val })}
          />

          <NumberStepper
            id="win-crew-threshold"
            label="Impostor gana al quedar ≤ inocentes"
            helper="Por defecto gana cuando solo queda 1 inocente."
            value={config.impostorWinRemainingCrew}
            min={1}
            max={maxRemainingCrew}
            step={1}
            disabled={!isHost}
            onChange={(val) => onUpdateConfig({ impostorWinRemainingCrew: val })}
          />
        </div>
      </section>

      <section className="action-footer">
        {isHost ? (
          <div className="stack-sm">
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              disabled={connectedCount < 3}
              onClick={onStartRound}
            >
              Comenzar ronda
            </button>
            {connectedCount < 3 && (
              <p className="muted-text text-center">
                Se necesitan al menos 3 jugadores conectados para iniciar.
              </p>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={onReturnToLobby}
            >
              Volver a la sala de espera
            </button>
          </div>
        ) : (
          <div className="card card-subtle text-center">
            <p className="muted-text">
              Esperando a que el anfitrión comience la ronda…
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
