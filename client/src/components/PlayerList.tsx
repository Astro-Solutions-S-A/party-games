export type BadgeTone = "primary" | "success" | "amber" | "danger" | "muted";

export interface PlayerBadge {
  label: string;
  tone: BadgeTone;
}

export interface PlayerListItem {
  id: string;
  name: string;
  statusDot?: "online" | "offline" | "ejected";
  isMe?: boolean;
  isCurrentTurn?: boolean;
  isEjected?: boolean;
  isDisconnected?: boolean;
  badges?: PlayerBadge[];
}

interface PlayerListProps {
  items: PlayerListItem[];
}

export function PlayerList({ items }: PlayerListProps) {
  return (
    <ul className="player-list">
      {items.map((item) => {
        const rowClass = [
          "player-row",
          item.isMe ? "is-me" : "",
          item.isCurrentTurn ? "is-current-turn" : "",
          item.isEjected ? "is-ejected" : "",
          item.isDisconnected ? "is-disconnected" : "",
        ]
          .filter(Boolean)
          .join(" ");

        const dotClass =
          item.statusDot === "ejected"
            ? "is-ejected-dot"
            : item.statusDot === "online"
              ? "is-online"
              : "is-offline";

        return (
          <li key={item.id} className={rowClass}>
            <div className="player-row-main">
              {item.statusDot && (
                <span className={`status-dot ${dotClass}`} aria-hidden="true" />
              )}
              <span className="player-name">{item.name}</span>
            </div>

            {item.badges && item.badges.length > 0 && (
              <div className="badge-row">
                {item.badges.map((badge) => (
                  <span
                    key={`${item.id}-${badge.label}`}
                    className={`badge badge-${badge.tone}`}
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
