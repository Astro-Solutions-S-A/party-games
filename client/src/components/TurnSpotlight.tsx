import type { ReactNode } from "react";
import { Card } from "./Card.tsx";
import type { BadgeTone } from "./PlayerList.tsx";

export interface TurnSpotlightProps {
  eyebrow: string;
  title: string;
  badge?: string;
  badgeTone?: BadgeTone;
  headerAction?: ReactNode;
  isMyTurn?: boolean;
  hero?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  ariaLabel?: string;
}

/**
 * Shared spotlight card highlighting the active player/turn and primary actions
 * above the fold across all games.
 */
export function TurnSpotlight({
  eyebrow,
  title,
  badge,
  badgeTone = "amber",
  headerAction,
  isMyTurn = false,
  hero,
  meta,
  actions,
  ariaLabel = "Turno actual",
}: TurnSpotlightProps) {
  return (
    <Card
      className={`turn-spotlight${isMyTurn ? " is-my-turn" : ""}`}
      aria-label={ariaLabel}
      aria-live="polite"
      data-turn-spotlight=""
    >
      <div className="spotlight-header">
        <div className="spotlight-header-main">
          <span className="section-eyebrow">{eyebrow}</span>
          <h2 className="spotlight-title">{title}</h2>
        </div>
        {headerAction ??
          (badge && <span className={`badge badge-${badgeTone}`}>{badge}</span>)}
      </div>

      {hero && <div className="spotlight-hero">{hero}</div>}
      {meta && <div className="spotlight-meta">{meta}</div>}
      {actions && <div className="spotlight-actions">{actions}</div>}
    </Card>
  );
}
