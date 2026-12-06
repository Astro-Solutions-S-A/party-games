import { Banner } from "../../components/Banner.tsx";

interface NumeroGraceBannerProps {
  playerName: string;
  graceMs: number;
}

/** Shown while the player in turn is disconnected but may still return (timer keeps running). */
export function NumeroGraceBanner({ playerName, graceMs }: NumeroGraceBannerProps) {
  const seconds = Math.ceil(graceMs / 1000);
  return (
    <Banner variant="warning" ariaLive="polite">
      <span>
        {playerName} se desconectó. Esperando {seconds} s a que regrese; si no
        vuelve, se pasa su turno.
      </span>
    </Banner>
  );
}
