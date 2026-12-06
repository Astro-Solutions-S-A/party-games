import { useState, type FormEvent } from "react";
import { Button } from "../../components/Button.tsx";
import { Card } from "../../components/Card.tsx";
import { SegmentedControl } from "../../components/SegmentedControl.tsx";
import type { NumeroSnapshot } from "../../net/types.ts";

const MAX_LABEL_LENGTH = 40;

interface NumeroThemeCardProps {
  numero: NumeroSnapshot;
  editable: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

function CustomLabelForm({
  savedLabel,
  editable,
  onSave,
}: {
  savedLabel: string;
  editable: boolean;
  onSave: (label: string) => void;
}) {
  const [draft, setDraft] = useState(savedLabel);
  const clean = draft.trim().replace(/\s+/g, " ");
  const canSave = editable && clean.length > 0 && clean !== savedLabel;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSave) onSave(clean);
  };

  return (
    <form className="field" onSubmit={handleSubmit} noValidate>
      <label className="field-label" htmlFor="numero-custom-label">
        Nombre del tema
      </label>
      <div className="input-row">
        <input
          id="numero-custom-label"
          className="input"
          type="text"
          maxLength={MAX_LABEL_LENGTH}
          placeholder="Ej. Peso en kilos"
          value={draft}
          disabled={!editable}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" disabled={!canSave}>
          Guardar
        </Button>
      </div>
      <span className="field-helper">
        Obligatorio para empezar (máx. {MAX_LABEL_LENGTH} caracteres).
      </span>
    </form>
  );
}

export function NumeroThemeCard({
  numero,
  editable,
  onUpdateConfig,
}: NumeroThemeCardProps) {
  const { config, themes } = numero;
  const options = themes.map((theme) => ({
    value: theme.id,
    label: theme.label,
  }));

  return (
    <Card>
      <div className="card-header">
        <div>
          <span className="section-eyebrow">El número</span>
          <h2 className="card-title">Configuración de la partida</h2>
        </div>
      </div>
      <p className="muted-text">
        {editable
          ? "Elige qué número le toca adivinar a cada jugador."
          : "El anfitrión está ajustando las reglas de la partida."}
      </p>
      <SegmentedControl
        options={options}
        value={config.themeId}
        disabled={!editable}
        ariaLabel="Tema"
        onChange={(themeId) => onUpdateConfig({ themeId })}
      />
      {config.themeId === "personalizado" && (
        <CustomLabelForm
          key={config.customLabel}
          savedLabel={config.customLabel}
          editable={editable}
          onSave={(customLabel) => onUpdateConfig({ customLabel })}
        />
      )}
    </Card>
  );
}
