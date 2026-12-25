import type { VeintiunoCardSnapshot } from "../../net/types.ts";
import { cardLabel, SUIT_SYMBOLS } from "./veintiunoText.ts";

export function PlayingCard({
  card,
  hiddenNote,
}: {
  card: VeintiunoCardSnapshot;
  /** Marks the hidden card and says who can see it. */
  hiddenNote?: string;
}) {
  const red = card.suit === "hearts" || card.suit === "diamonds";
  const label = cardLabel(card);
  return (
    <span
      className={`veintiuno-card${red ? " is-red" : ""}${hiddenNote ? " is-hole" : ""}`}
      role="img"
      aria-label={hiddenNote ? `${label}, carta oculta: ${hiddenNote}` : label}
    >
      <span className="veintiuno-card-face" aria-hidden="true">
        {card.rank}
        {SUIT_SYMBOLS[card.suit]}
      </span>
      {hiddenNote && (
        <span className="veintiuno-card-note" aria-hidden="true">
          {hiddenNote}
        </span>
      )}
    </span>
  );
}

export function FaceDownCard({ label = "Carta oculta" }: { label?: string }) {
  return (
    <span className="veintiuno-card is-back" role="img" aria-label={label}>
      <span className="veintiuno-card-face" aria-hidden="true">
        ?
      </span>
    </span>
  );
}

/** A hand: the hidden card (face down unless given) followed by face-up cards. */
export function CardRow({
  cards,
  hidden,
  hiddenNote,
}: {
  cards: VeintiunoCardSnapshot[];
  hidden?: VeintiunoCardSnapshot | null;
  hiddenNote?: string;
}) {
  return (
    <div className="veintiuno-card-row">
      {hidden ? (
        <PlayingCard card={hidden} hiddenNote={hiddenNote ?? "Oculta"} />
      ) : (
        <FaceDownCard />
      )}
      {cards.map((card, index) => (
        // Cards are only appended and duplicates exist with two decks.
        <PlayingCard key={index} card={card} />
      ))}
    </div>
  );
}
