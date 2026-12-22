import { useState, type FormEvent } from "react";
import { Button } from "../components/Button.tsx";
import { Card } from "../components/Card.tsx";
import { MessageBanners } from "../components/MessageBanners.tsx";
import { SegmentedControl } from "../components/SegmentedControl.tsx";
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

const TAB_OPTIONS: Array<{ value: HomeTab; label: string }> = [
  { value: "create", label: "Crear sala" },
  { value: "join", label: "Unirse a sala" },
];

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

function HomeHero() {
  return (
    <section className="hero">
      <span className="hero-badge">Juegos en grupo desde tu celular</span>
      <h1 className="hero-title">Party Games</h1>
      <span className="hero-divider" aria-hidden="true" />
      <p className="hero-subtitle">
        Crea una sala en segundos, comparte el código de 4 letras y jueguen
        juntos sin cuentas ni registros.
      </p>
    </section>
  );
}

function HomeHowItWorks() {
  return (
    <Card variant="subtle">
      <h2 className="section-eyebrow">¿Cómo funciona?</h2>
      <ul className="hint-list">
        <li>Un jugador crea la sala y comparte el código de 4 letras.</li>
        <li>Se necesitan al menos 3 jugadores conectados para empezar.</li>
        <li>
          Si bloqueas el celular o recargas, puedes retomar tu asiento durante
          60 segundos.
        </li>
      </ul>
    </Card>
  );
}

interface HomeFormCardProps {
  activeTab: HomeTab;
  name: string;
  code: string;
  isConnecting: boolean;
  onSwitchTab: (tab: HomeTab) => void;
  onNameChange: (value: string) => void;
  onCodeChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function RoomCodeField({
  code,
  disabled,
  onChange,
}: {
  code: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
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
        onChange={(event) =>
          onChange(
            event.target.value
              .toUpperCase()
              .replace(/[^A-Z]/g, "")
              .slice(0, 4),
          )
        }
        disabled={disabled}
      />
    </div>
  );
}

function HomeFormCard({
  activeTab,
  name,
  code,
  isConnecting,
  onSwitchTab,
  onNameChange,
  onCodeChange,
  onSubmit,
}: HomeFormCardProps) {
  const submitLabel = isConnecting
    ? activeTab === "create"
      ? "Creando sala…"
      : "Uniéndose a la sala…"
    : activeTab === "create"
      ? "Crear sala"
      : "Unirse a sala";

  return (
    <Card>
      <SegmentedControl
        role="tablist"
        ariaLabel="Acción de sala"
        options={TAB_OPTIONS}
        value={activeTab}
        disabled={isConnecting}
        onChange={onSwitchTab}
      />

      <form className="stack-md" onSubmit={onSubmit} noValidate>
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
            onChange={(event) => onNameChange(event.target.value)}
            disabled={isConnecting}
          />
        </div>

        {activeTab === "join" && (
          <RoomCodeField
            code={code}
            disabled={isConnecting}
            onChange={onCodeChange}
          />
        )}

        <Button type="submit" size="lg" block disabled={isConnecting}>
          {submitLabel}
        </Button>
      </form>
    </Card>
  );
}

function validateHomeForm(
  activeTab: HomeTab,
  name: string,
  code: string,
): { error: string } | { trimmedName: string; cleanCode: string } {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    return { error: "Escribe tu nombre para continuar." };
  }
  const cleanCode = code.trim().toUpperCase();
  if (activeTab === "join" && cleanCode.length !== 4) {
    return { error: "El código de sala debe tener 4 letras." };
  }
  return { trimmedName, cleanCode };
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);
    onClearError();
    onClearInfo();

    const result = validateHomeForm(activeTab, name, code);
    if ("error" in result) {
      setLocalError(result.error);
      return;
    }
    if (activeTab === "create") {
      await onCreateRoom(result.trimmedName);
      return;
    }
    await onJoinRoom(result.cleanCode, result.trimmedName);
  };

  return (
    <div className="stack-lg">
      <HomeHero />
      <MessageBanners
        infoMessage={infoMessage}
        errorMessage={localError ?? errorMessage}
        onClearInfo={onClearInfo}
        onClearError={() => {
          setLocalError(null);
          onClearError();
        }}
      />
      <HomeFormCard
        activeTab={activeTab}
        name={name}
        code={code}
        isConnecting={isConnecting}
        onSwitchTab={(next) => {
          setActiveTab(next);
          setLocalError(null);
          onClearError();
        }}
        onNameChange={(next) => {
          setName(next);
          if (localError) setLocalError(null);
        }}
        onCodeChange={(next) => {
          setCode(next);
          if (localError) setLocalError(null);
        }}
        onSubmit={handleSubmit}
      />
      <HomeHowItWorks />
      <footer className="home-brand-footer">Astro Solutions</footer>
    </div>
  );
}
