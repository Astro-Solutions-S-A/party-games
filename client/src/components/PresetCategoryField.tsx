import type { PresetCategorySnapshot, PresetMode } from "../net/types.ts";
import { formatCount } from "../utils/pluralize.ts";
import { SegmentedControl } from "./SegmentedControl.tsx";

const PRESET_MODE_OPTIONS: Array<{ value: PresetMode; label: string }> = [
  { value: "fallback", label: "Respaldo" },
  { value: "complement", label: "Complemento" },
];

interface PresetCategoryFieldProps {
  categories: PresetCategorySnapshot[];
  categoryId: string;
  presetMode: PresetMode;
  editable: boolean;
  selectId?: string;
  showLabels?: boolean;
  showHelper?: boolean;
  onChangeCategory: (categoryId: string) => void;
  onChangeMode: (mode: PresetMode) => void;
}

export function PresetCategoryField({
  categories,
  categoryId,
  presetMode,
  editable,
  selectId = "preset-category-select",
  showLabels = true,
  showHelper = true,
  onChangeCategory,
  onChangeMode,
}: PresetCategoryFieldProps) {
  const selected = categories.find((cat) => cat.id === categoryId);

  return (
    <div className={showLabels ? "stack-md" : "stack-sm"}>
      <div className="field">
        {showLabels && (
          <label className="field-label" htmlFor={selectId}>
            Categoría predeterminada
          </label>
        )}
        {editable ? (
          <select
            id={selectId}
            className="input select"
            aria-label={showLabels ? undefined : "Categoría predeterminada"}
            value={categoryId}
            onChange={(event) => onChangeCategory(event.target.value)}
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name} ({formatCount(cat.entryCount, "palabra", "palabras")})
              </option>
            ))}
          </select>
        ) : (
          <div className="readonly-value">
            {selected
              ? `${selected.name} (${formatCount(selected.entryCount, "palabra", "palabras")})`
              : "Predeterminada"}
          </div>
        )}
      </div>

      <div className="field">
        {showLabels && (
          <span className="field-label">Uso de la categoría</span>
        )}
        <SegmentedControl
          options={PRESET_MODE_OPTIONS}
          value={presetMode}
          disabled={!editable}
          ariaLabel="Uso de la categoría"
          onChange={(mode) => {
            if (editable && mode !== presetMode) {
              onChangeMode(mode);
            }
          }}
        />
        {showHelper && (
          <span className="field-helper">
            {presetMode === "fallback"
              ? "Usa palabras de los jugadores y recurre a la categoría solo si hace falta."
              : "Mezcla las palabras de los jugadores con las de la categoría elegida."}
          </span>
        )}
      </div>
    </div>
  );
}
