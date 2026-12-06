import type { BadgeTone } from "./PlayerList.tsx";

export interface MyStatusLineProps {
  label?: string;
  status: string;
  tone?: BadgeTone;
  detail?: string;
  points?: number;
}

/** Compact single-line summary of the viewer's own status and room score. */
export function MyStatusLine({
  label = "Tu estado",
  status,
  tone = "primary",
  detail,
  points,
}: MyStatusLineProps) {
  return (
    <div className="my-status-line" aria-label={label} data-my-status="">
      <div className="my-status-main">
        <span className="my-status-label">{label}</span>
        <span className={`badge badge-${tone}`}>{status}</span>
      </div>
      {(detail || typeof points === "number") && (
        <div className="my-status-meta">
          {detail && <span>{detail}</span>}
          {typeof points === "number" && (
            <span className="my-status-points">{points} pts</span>
          )}
        </div>
      )}
    </div>
  );
}
