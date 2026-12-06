import { Banner } from "../../components/Banner.tsx";

interface NumeroLastChanceBannerProps {
  isMyTurn: boolean;
  playerName: string;
}

/** Shown during the "Última oportunidad" turn: the lone remaining player's final turn. */
export function NumeroLastChanceBanner({
  isMyTurn,
  playerName,
}: NumeroLastChanceBannerProps) {
  return (
    <Banner variant="warning" ariaLive="polite">
      <span>
        <strong>Última oportunidad.</strong>{" "}
        {isMyTurn
          ? "Eres el único que falta: este es tu turno final y la partida termina después."
          : `${playerName} es el único que falta: es su turno final y la partida termina después.`}
      </span>
    </Banner>
  );
}
