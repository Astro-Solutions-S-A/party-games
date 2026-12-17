import type { OndaRevealGuessSnapshot } from "../net/types.ts";
import { formatCount } from "../utils/pluralize.ts";
import { clampPercent } from "../utils/spectrum.ts";
import {
  SpectrumEndpoints,
  SpectrumScaleTicks,
  SpectrumZonesOverlay,
} from "./SpectrumSlider.tsx";
import { ONDA_GOOD_GUESS_POINTS, ONDA_ZONE_LEGEND } from "../games/onda/ondaScale.ts";

const MARKER_PALETTE = [
  "#38bdf8",
  "#f472b6",
  "#fbbf24",
  "#a78bfa",
  "#fb923c",
  "#2dd4bf",
] as const;

interface SpectrumRevealScaleProps {
  leftLabel: string;
  rightLabel: string;
  target: number;
  guesses: OndaRevealGuessSnapshot[];
  mySessionId: string;
}

function markerColor(index: number): string {
  return MARKER_PALETTE[index % MARKER_PALETTE.length];
}

function initialOf(name: string): string {
  const trimmed = name.trim();
  return trimmed.length > 0 ? trimmed[0].toUpperCase() : "?";
}

function RevealGuessRow({
  entry,
  color,
  target,
  isMe,
}: {
  entry: OndaRevealGuessSnapshot;
  color: string;
  target: number;
  isMe: boolean;
}) {
  const ptsTone = entry.points >= ONDA_GOOD_GUESS_POINTS ? "badge-success" : entry.points > 0 ? "badge-primary" : "badge-muted";
  const pointsLabel = entry.points > 0
    ? `+${formatCount(entry.points, "punto", "puntos")}`
    : formatCount(0, "punto", "puntos");

  return (
    <li className={`onda-reveal-row${isMe ? " is-me" : ""}`}>
      <div className="onda-reveal-row-head">
        <div className="onda-reveal-who">
          <span
            className="onda-marker-dot"
            style={{ backgroundColor: entry.locked ? color : "var(--text-muted)" }}
            aria-hidden="true"
          />
          <span className="player-name">{entry.name}</span>
          {isMe && <span className="badge badge-primary">Tú</span>}
        </div>
        <div className="badge-row">
          {entry.locked ? (
            <span className="badge badge-muted">
              {entry.guess} · {entry.distance === 0 ? "¡Exacto!" : `±${entry.distance}`}
            </span>
          ) : (
            <span className="badge badge-muted">Sin fijar</span>
          )}
          <span className={`badge ${ptsTone}`}>{pointsLabel}</span>
        </div>
      </div>

      {entry.locked && (
        <div className="onda-mini-track" aria-hidden="true">
          <span
            className="onda-mini-target"
            style={{ left: `${clampPercent(target)}%` }}
          />
          <span
            className="onda-mini-guess"
            style={{
              left: `${clampPercent(entry.guess)}%`,
              backgroundColor: color,
            }}
          />
        </div>
      )}
    </li>
  );
}

export function SpectrumRevealScale({
  leftLabel,
  rightLabel,
  target,
  guesses,
  mySessionId,
}: SpectrumRevealScaleProps) {
  const safeTarget = clampPercent(target);
  const sortedGuesses = [...guesses].sort((a, b) => {
    if (a.locked !== b.locked) return a.locked ? -1 : 1;
    if (a.points !== b.points) return b.points - a.points;
    return a.distance - b.distance;
  });

  return (
    <div className="stack-md">
      <div className="onda-reveal-target-bar">
        <span className="badge badge-success">Objetivo: {safeTarget}</span>
        <span className="onda-zone-legend">
          {ONDA_ZONE_LEGEND}
        </span>
      </div>

      <SpectrumEndpoints leftLabel={leftLabel} rightLabel={rightLabel} />

      <div className="spectrum-reveal-bar" aria-label={`Objetivo en ${safeTarget} de 100`}>
        <div className="spectrum-track spectrum-track-lg">
          <SpectrumZonesOverlay target={safeTarget} />
          {sortedGuesses.map((entry, index) =>
            entry.locked ? (
              <span
                key={entry.sessionId}
                className="spectrum-guess-pin"
                style={{
                  left: `${clampPercent(entry.guess)}%`,
                  backgroundColor: markerColor(index),
                }}
                title={`${entry.name}: ${entry.guess}`}
                aria-hidden="true"
              >
                {initialOf(entry.name)}
              </span>
            ) : null,
          )}
        </div>
      </div>

      <SpectrumScaleTicks />

      <ul className="onda-reveal-list" aria-label="Respuestas del turno">
        {sortedGuesses.map((entry, index) => (
          <RevealGuessRow
            key={entry.sessionId}
            entry={entry}
            color={markerColor(index)}
            target={safeTarget}
            isMe={entry.sessionId === mySessionId}
          />
        ))}
      </ul>
    </div>
  );
}
