import { Banner } from "../../components/Banner.tsx";

/** Shown to players who joined while a match was running. */
export function NumeroSpectatorBanner() {
  return (
    <Banner variant="info">
      <span>
        <strong>Espectador:</strong> llegaste con la partida en curso. Ves el
        tablero, pero no tienes número ni confirmas turnos. Juegas desde la
        próxima partida.
      </span>
    </Banner>
  );
}
