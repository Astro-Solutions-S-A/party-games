import { useState, type FormEvent } from "react";
import { formatCount } from "../utils/pluralize.ts";
import { Button } from "./Button.tsx";

export interface EntryPoolInputProps {
  label: string;
  inputId: string;
  placeholder: string;
  helpText: string;
  entries: string[];
  entryCount?: number;
  maxEntries: number;
  maxEntryLength: number;
  maxEntryWords: number;
  disabled?: boolean;
  submitLabel?: string;
  entriesHeading?: string;
  removeLabelPrefix?: string;
  statusMessage?: string | null;
  statusTone?: "muted" | "success";
  externalFeedback?: string | null;
  onSubmit: (rawText: string) => void;
  onRemove: (entry: string) => void;
}

interface PreviewHint {
  text: string;
  tone: "info" | "warning";
}

function splitRawEntries(rawText: string): string[] {
  return rawText
    .split(/[,;\r\n]+/)
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter((part) => part.length > 0);
}

function normalizeEntryKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function buildPreviewHint(
  pieces: string[],
  entries: string[],
  remaining: number,
  maxEntryLength: number,
  maxEntryWords: number,
): PreviewHint | null {
  if (pieces.length === 0) return null;

  const existingKeys = new Set(entries.map(normalizeEntryKey));
  const seenInBatch = new Set<string>();
  let hasTooLong = false;
  let hasTooManyWords = false;
  let hasDuplicate = false;

  for (const piece of pieces) {
    if (piece.length > maxEntryLength) hasTooLong = true;
    if (piece.split(" ").length > maxEntryWords) hasTooManyWords = true;
    const key = normalizeEntryKey(piece);
    if (existingKeys.has(key) || seenInBatch.has(key)) hasDuplicate = true;
    seenInBatch.add(key);
  }

  if (pieces.length > 1) {
    const base = `Se enviarán ${formatCount(pieces.length, "entrada", "entradas")} por separado.`;
    if (hasTooLong || hasTooManyWords) {
      return {
        text: `${base} Alguna supera el máximo de ${formatCount(maxEntryLength, "caracter", "caracteres")} o ${formatCount(maxEntryWords, "palabra", "palabras")}.`,
        tone: "warning",
      };
    }
    if (pieces.length > remaining) {
      return {
        text: `${base} Solo caben ${remaining} más.`,
        tone: "warning",
      };
    }
    if (hasDuplicate) {
      return { text: `${base} Hay entradas repetidas.`, tone: "warning" };
    }
    return { text: base, tone: "info" };
  }

  if (hasTooLong) {
    return {
      text: `Supera el máximo de ${formatCount(maxEntryLength, "caracter", "caracteres")}.`,
      tone: "warning",
    };
  }
  if (hasTooManyWords) {
    return {
      text: `Supera el máximo de ${formatCount(maxEntryWords, "palabra", "palabras")}.`,
      tone: "warning",
    };
  }
  if (hasDuplicate) {
    return { text: "Ya enviaste esa entrada.", tone: "warning" };
  }
  return null;
}

function EntryChipList({
  entries,
  heading,
  removeLabelPrefix,
  disabled,
  onRemove,
}: {
  entries: string[];
  heading: string;
  removeLabelPrefix: string;
  disabled: boolean;
  onRemove: (entry: string) => void;
}) {
  if (entries.length === 0) return null;

  return (
    <div className="stack-xs">
      <span className="section-eyebrow">{heading}</span>
      <div className="chip-list" role="list">
        {entries.map((entry) => (
          <span key={entry} className="chip chip-removable" role="listitem">
            <span className="chip-label">{entry}</span>
            <button
              type="button"
              className="chip-remove"
              onClick={() => onRemove(entry)}
              disabled={disabled}
              aria-label={`${removeLabelPrefix} ${entry}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

function EntryPoolFeedback({
  helpId,
  helpText,
  previewHint,
  localError,
  externalFeedback,
  statusMessage,
  statusTone,
}: {
  helpId: string;
  helpText: string;
  previewHint: PreviewHint | null;
  localError: string | null;
  externalFeedback: string | null;
  statusMessage: string | null;
  statusTone: "muted" | "success";
}) {
  return (
    <>
      {localError && (
        <span className="field-error" role="alert">
          {localError}
        </span>
      )}
      {externalFeedback && (
        <span className="field-error field-error-inline" role="alert">
          {externalFeedback}
        </span>
      )}
      {previewHint && (
        <span
          className={`field-helper ${
            previewHint.tone === "warning"
              ? "field-preview-warning"
              : "field-preview-info"
          }`}
        >
          {previewHint.text}
        </span>
      )}
      <span id={helpId} className="field-helper">
        {helpText}
      </span>
      {statusMessage && (
        <span
          className={`field-helper ${
            statusTone === "success" ? "text-success" : ""
          }`}
        >
          {statusMessage}
        </span>
      )}
    </>
  );
}

/** Server feedback stays under the input until the user edits it or submits again. */
function useDismissableFeedback(externalFeedback: string | null) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  return {
    visible:
      externalFeedback && externalFeedback !== dismissed
        ? externalFeedback
        : null,
    dismiss: () => setDismissed(externalFeedback),
    reset: () => setDismissed(null),
  };
}

export function EntryPoolInput(props: EntryPoolInputProps) {
  const {
    label, inputId, placeholder, helpText, entries, entryCount,
    maxEntries, maxEntryLength, maxEntryWords, disabled = false,
    submitLabel = "Enviar", entriesHeading = "Tus entradas",
    removeLabelPrefix = "Quitar", statusMessage = null,
    statusTone = "muted", externalFeedback = null, onSubmit, onRemove,
  } = props;
  const [entryText, setEntryText] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const feedback = useDismissableFeedback(externalFeedback);
  const count = entryCount ?? entries.length;
  const remaining = Math.max(0, maxEntries - count);
  const isInputDisabled = disabled || remaining === 0;
  const pieces = splitRawEntries(entryText);
  const previewHint = isInputDisabled ? null : buildPreviewHint(
    pieces, entries, remaining, maxEntryLength, maxEntryWords,
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isInputDisabled) return;
    if (pieces.length === 0) {
      setLocalError("Escribe al menos una entrada antes de enviar.");
      return;
    }
    setLocalError(null);
    feedback.reset();
    onSubmit(entryText);
    setEntryText("");
  };

  return (
    <div className="stack-md">
      <form className="stack-sm" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <div className="field-label-row">
            <label className="field-label" htmlFor={inputId}>{label}</label>
            <span className="field-counter">{count}/{maxEntries}</span>
          </div>
          <div className="input-row">
            <input
              id={inputId}
              className="input"
              type="text"
              placeholder={placeholder}
              value={entryText}
              disabled={isInputDisabled}
              aria-describedby={`${inputId}-help`}
              onChange={(event) => {
                setEntryText(event.target.value);
                if (localError) setLocalError(null);
                feedback.dismiss();
              }}
            />
            <Button type="submit" disabled={isInputDisabled || !entryText.trim()}>
              {submitLabel}
            </Button>
          </div>
          <EntryPoolFeedback
            helpId={`${inputId}-help`}
            helpText={helpText}
            previewHint={previewHint}
            localError={localError}
            externalFeedback={feedback.visible}
            statusMessage={statusMessage}
            statusTone={statusTone}
          />
        </div>
      </form>
      <EntryChipList entries={entries} heading={entriesHeading}
        removeLabelPrefix={removeLabelPrefix} disabled={disabled} onRemove={onRemove} />
    </div>
  );
}
