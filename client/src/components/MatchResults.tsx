import { useState, type ReactNode } from "react";
import { formatCount } from "../utils/pluralize.ts";
import { Button } from "./Button.tsx";
import { Card, type CardVariant } from "./Card.tsx";
import { HostActionFooter } from "./HostActionFooter.tsx";

export interface MatchResultEntry {
  sessionId: string;
  name: string;
  matchPoints: number;
  totalPoints: number;
  rank: number;
}

export interface MatchResultsProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  variant?: CardVariant;
  entries: MatchResultEntry[];
  mySessionId: string;
  detailsTitle?: string;
  details: ReactNode;
  footer: ReactNode;
}

function formatMatchPoints(points: number): string {
  const formatted = formatCount(points, "punto", "puntos");
  return points > 0 ? `+${formatted}` : formatted;
}

function podiumClass(rank: number): string {
  if (rank === 1) return " is-podium-1";
  if (rank === 2) return " is-podium-2";
  if (rank === 3) return " is-podium-3";
  return "";
}

function MatchResultRow({
  entry,
  isMe,
}: {
  entry: MatchResultEntry;
  isMe: boolean;
}) {
  const deltaTone =
    entry.matchPoints > 0
      ? " is-positive"
      : entry.matchPoints < 0
        ? " is-negative"
        : "";

  return (
    <li
      className={`match-results-row${podiumClass(entry.rank)}${
        isMe ? " is-me" : ""
      }`}
    >
      <span className="match-results-rank">#{entry.rank}</span>
      <div className="match-results-player">
        <span className="player-name">{entry.name}</span>
        {isMe && <span className="badge badge-primary">Tú</span>}
      </div>
      <div className="match-results-points">
        <span className={`match-results-delta${deltaTone}`}>
          {formatMatchPoints(entry.matchPoints)}
        </span>
        <span className="match-results-total">
          Total: {entry.totalPoints} pts
        </span>
      </div>
    </li>
  );
}

export interface MatchResultsFooterProps {
  isHost: boolean;
  connectedCount: number;
  minPlayers: number;
  waitingText: string;
  newMatchLabel: string;
  minPlayersText: string;
  returnLabel?: string;
  onNewMatch: () => void;
  onOpenConfig: () => void;
  onReturnToLobby: () => void;
}

/** Shared host action footer for all game results screens. */
export function MatchResultsFooter({
  isHost,
  connectedCount,
  minPlayers,
  waitingText,
  newMatchLabel,
  minPlayersText,
  returnLabel = "Volver a la sala",
  onNewMatch,
  onOpenConfig,
  onReturnToLobby,
}: MatchResultsFooterProps) {
  return (
    <HostActionFooter isHost={isHost} waitingText={waitingText}>
      <Button
        size="lg"
        block
        disabled={connectedCount < minPlayers}
        onClick={onNewMatch}
      >
        {newMatchLabel}
      </Button>
      {connectedCount < minPlayers && (
        <p className="muted-text text-center">{minPlayersText}</p>
      )}
      <div className="button-row-2">
        <Button variant="secondary" onClick={onOpenConfig}>
          Configuración
        </Button>
        <Button variant="ghost" onClick={onReturnToLobby}>
          {returnLabel}
        </Button>
      </div>
    </HostActionFooter>
  );
}

/**
 * Shared end-of-match leaderboard used across all games: ranking by match
 * points (with competition tie positions), room totals, collapsible per-game
 * details below, and host footer.
 */
export function MatchResults({
  eyebrow = "Resultados",
  title,
  subtitle,
  variant = "default",
  entries,
  mySessionId,
  detailsTitle = "Detalles de la partida",
  details,
  footer,
}: MatchResultsProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <div className="stack-md" data-match-results="">
      <Card variant={variant} aria-label={title}>
        <div className="card-header">
          <div>
            <span className="section-eyebrow">{eyebrow}</span>
            <h2 className="card-title">{title}</h2>
          </div>
          <span className="pill pill-muted">
            {formatCount(entries.length, "jugador", "jugadores")}
          </span>
        </div>

        {subtitle && <p className="muted-text">{subtitle}</p>}

        {entries.length === 0 ? (
          <p className="muted-text">No hay puntajes registrados.</p>
        ) : (
          <ol className="match-results-list">
            {entries.map((entry) => (
              <MatchResultRow
                key={entry.sessionId}
                entry={entry}
                isMe={entry.sessionId === mySessionId}
              />
            ))}
          </ol>
        )}
      </Card>

      <section className="collapsible-card" data-match-details="">
        <button
          type="button"
          className="collapsible-trigger"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((prev) => !prev)}
        >
          <span className="collapsible-trigger-left">{detailsTitle}</span>
          <span className="collapsible-chevron" aria-hidden="true">
            ▾
          </span>
        </button>
        {detailsOpen && <div className="collapsible-body">{details}</div>}
      </section>

      {footer}
    </div>
  );
}
