import type { VoteTallySnapshot } from "../net/types.ts";
import { formatCount } from "../utils/pluralize.ts";

interface VoteTallyChipsProps {
  tallies: VoteTallySnapshot[];
}

export function VoteTallyChips({ tallies }: VoteTallyChipsProps) {
  if (tallies.length === 0) {
    return null;
  }

  return (
    <div className="tally-inline">
      {tallies.map((entry) => (
        <span key={entry.targetSessionId} className="chip chip-sm">
          {entry.targetName}: {formatCount(entry.votes, "voto", "votos")}
        </span>
      ))}
    </div>
  );
}
