import { MatchMakeError, ServerError } from "@colyseus/sdk";

function looksLikeSpanishMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    /[áéíóúñ¡¿]/.test(lower) ||
    lower.includes("jugador") ||
    lower.includes("sala") ||
    lower.includes("partida") ||
    lower.includes("nombre") ||
    lower.includes("anfitri") ||
    lower.includes("impostor") ||
    lower.includes("voto") ||
    lower.includes("ronda") ||
    lower.includes("secreto")
  );
}

export function translateConnectionError(
  err: unknown,
  context: "create" | "join" | "reconnect",
): string {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  const lower = rawMessage.toLowerCase();

  // Preserve Spanish errors returned directly by PartyRoom.onAuth / server handlers.
  if (rawMessage && looksLikeSpanishMessage(rawMessage)) {
    return rawMessage;
  }

  const code =
    err instanceof ServerError || err instanceof MatchMakeError
      ? err.code
      : typeof (err as { status?: unknown })?.status === "number"
        ? ((err as { status: number }).status)
        : undefined;

  if (
    code === 404 ||
    code === 4212 ||
    lower.includes("not found") ||
    lower.includes("does not exist") ||
    lower.includes("room \"")
  ) {
    if (context === "reconnect") {
      return "Tu sesión anterior expiró o la sala ya cerró.";
    }
    return "No se encontró ninguna sala con ese código.";
  }

  if (code === 409) {
    return "Ya existe un jugador con ese nombre en la sala.";
  }

  if (code === 403) {
    return "La partida ya está en curso. Podrás unirte cuando termine la ronda.";
  }

  if (code === 400) {
    return "Revisa los datos ingresados e inténtalo de nuevo.";
  }

  if (lower.includes("locked") || lower.includes("full") || lower.includes("maxclients")) {
    return "La sala está llena o no acepta nuevos jugadores en este momento.";
  }

  if (
    lower.includes("expired") ||
    lower.includes("reconnection") ||
    lower.includes("session")
  ) {
    return "Tu sesión anterior expiró. Puedes crear o unirte a una sala.";
  }

  if (
    lower.includes("failed to fetch") ||
    lower.includes("network") ||
    lower.includes("econnrefused") ||
    lower.includes("websocket") ||
    lower.includes("timeout")
  ) {
    return "No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.";
  }

  if (context === "reconnect") {
    return "No se pudo retomar la sesión anterior.";
  }

  return "Ocurrió un error al conectar con la sala. Inténtalo de nuevo.";
}
