import { useState, type ReactNode } from "react";

/** Preserves open/closed state across turn transitions within a match. */
const persistedOpenState = new Map<string, boolean>();

export interface CollapsiblePlayerListProps {
  count: number;
  label?: string;
  summary?: string;
  persistKey?: string;
  children: ReactNode;
}

/**
 * Collapsible player-list section ("Ver todos"), collapsed by default and
 * preserving its open/closed state across turn changes.
 */
export function CollapsiblePlayerList({
  count,
  label = "Ver todos",
  summary,
  persistKey,
  children,
}: CollapsiblePlayerListProps) {
  const [open, setOpen] = useState<boolean>(() =>
    persistKey ? (persistedOpenState.get(persistKey) ?? false) : false,
  );

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (persistKey) persistedOpenState.set(persistKey, next);
      return next;
    });
  };

  return (
    <section className="collapsible-card" data-collapsible-players="">
      <button
        type="button"
        className="collapsible-trigger"
        aria-expanded={open}
        onClick={toggle}
      >
        <span className="collapsible-trigger-left">
          <span>
            {label} ({count})
          </span>
        </span>
        <span className="collapsible-trigger-right">
          {summary && <span className="pill pill-muted">{summary}</span>}
          <span className="collapsible-chevron" aria-hidden="true">
            ▾
          </span>
        </span>
      </button>
      {open && <div className="collapsible-body">{children}</div>}
    </section>
  );
}
