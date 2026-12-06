import { useState, type FormEvent } from "react";
import { loadSavedPlayerName } from "../net/storage.ts";

interface HomeScreenProps {
  isConnecting: boolean;
  errorMessage: string | null;
  infoMessage: string | null;
  onCreateRoom: (name: string) => Promise<void>;
  onJoinRoom: (code: string, name: string) => Promise<void>;
  onClearError: () => void;
  onClearInfo: () => void;
}

type HomeTab = "create" | "join";

function readInitialRoomCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const sala = params.get("sala") ?? params.get("room") ?? "";
    return sala
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 4);
  } catch {
    return "";
  }
}

export function HomeScreen({
  isConnecting,
  errorMessage,
  infoMessage,
  onCreateRoom,
  onJoinRoom,
  onClearError,
  onClearInfo,
}: HomeScreenProps) {
  const initialCode = readInitialRoomCode();
  const [activeTab, setActiveTab] = useState<HomeTab>(
    initialCode.length > 0 ? "join" : "create",
  );
  const [name, setName] = useState<string>(() => loadSavedPlayerName());
  const [code, setCode] = useState<string>(initialCode);
  const [localError, setLocalError] = useState<string | null>(null);

  const visibleError = localError ?? errorMessage;

  const switchTab = (next: HomeTab) => {
    setActiveTab(next);
    setLocalError(null);
    onClearError();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    onClearError();
    onClearInfo();

    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setLocalError("Escribe tu nombre para continuar.");
      return;
    }

    if (activeTab === "create") {
      await onCreateRoom(trimmedName);
      return;
    }

    const cleanCode = code.trim().toUpperCase();
    if (cleanCode.length !== 4) {
      setLocalError("El código de sala debe tener 4 letras.");
      return;
    }

    await onJoinRoom(cleanCode, trimmedName);
  };

  return (
    <main className="app-container home-screen">
      <section className="hero">
        <span className="hero-badge">Juegos en grupo desde tu celular</span>
        <h1 className="hero-title">Party Games</h1>
        <p className="hero-subtitle">
          Crea una sala en segundos, comparte el código de 4 letras y jueguen juntos sin cuentas ni registros.
        </p>
      </section>

      {infoMessage && (
        <div className="banner banner-info" role="status">
          <span>{infoMessage}</span>
          <button
            type="button"
            className="banner-close"
            onClick={onClearInfo}
            aria-label="Cerrar aviso"
          >
            ×
          </button>
        </div>
      )}

      {visibleError && (
        <div className="banner banner-danger" role="alert">
          <span>{visibleError}</span>
          <button
            type="button"
            className="banner-close"
            onClick={() => {
              setLocalError(null);
              onClearError();
            }}
            aria-label="Cerrar error"
          >
            ×
          </button>
        </div>
      )}

      <section className="card">
        <div className="segmented-control" role="tablist" aria-label="Acción de sala">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "create"}
            className={`segmented-btn${activeTab === "create" ? " is-active" : ""}`}
            onClick={() => switchTab("create")}
            disabled={isConnecting}
          >
            Crear sala
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "join"}
            className={`segmented-btn${activeTab === "join" ? " is-active" : ""}`}
            onClick={() => switchTab("join")}
            disabled={isConnecting}
          >
            Unirse a sala
          </button>
        </div>

        <form className="stack-md" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label className="field-label" htmlFor="player-name-input">
              Tu nombre
            </label>
            <input
              id="player-name-input"
              className="input"
              type="text"
              inputMode="text"
              autoComplete="nickname"
              placeholder="Ej. Camila"
              maxLength={24}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (localError) setLocalError(null);
              }}
              disabled={isConnecting}
            />
          </div>

          {activeTab === "join" && (
            <div className="field">
              <label className="field-label" htmlFor="room-code-input">
                Código de sala
              </label>
              <input
                id="room-code-input"
                className="input input-code"
                type="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="ABCD"
                maxLength={4}
                value={code}
                onChange={(event) => {
                  const formatted = event.target.value
                    .toUpperCase()
                    .replace(/[^A-Z]/g, "")
                    .slice(0, 4);
                  setCode(formatted);
                  if (localError) setLocalError(null);
                }}
                disabled={isConnecting}
              />
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-lg btn-block"
            disabled={isConnecting}
          >
            {isConnecting
              ? activeTab === "create"
                ? "Creando sala…"
                : "Uniéndose a la sala…"
              : activeTab === "create"
                ? "Crear sala"
                : "Unirse a sala"}
          </button>
        </form>
      </section>

      <section className="card card-subtle">
        <h2 className="section-eyebrow">¿Cómo funciona?</h2>
        <ul className="hint-list">
          <li>Un jugador crea la sala y comparte el código de 4 letras.</li>
          <li>Se necesitan al menos 3 jugadores conectados para empezar.</li>
          <li>Si bloqueas el celular o recargas, puedes retomar tu asiento durante 60 segundos.</li>
        </ul>
      </section>
    </main>
  );
}
