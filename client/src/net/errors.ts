import { MatchMakeError, ServerError } from "@colyseus/sdk";

type ErrorContext = "create" | "join" | "reconnect";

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

function extractErrorCode(err: unknown): number | undefined {
  if (err instanceof ServerError || err instanceof MatchMakeError) {
    return err.code;
  }
  const status = (err as { status?: unknown })?.status;
  return typeof status === "number" ? status : undefined;
}

function translateByCode(
  code: number | undefined,
  lower: string,
  context: ErrorContext,
): string | null {
  if (
    code === 404 ||
    code === 4212 ||
    lower.includes("not found") ||
    lower.includes("does not exist") ||
    lower.includes('room "')
  ) {
    return context === "reconnect"
      ? "Tu sesión anterior expiró o la sala ya cerró."
      : "No se encontró ninguna sala con ese código.";
  }
  if (code === 409) return "Ya existe un jugador con ese nombre en la sala.";
  if (code === 403) {
    return "La partida ya está en curso. Podrás unirte cuando termine la ronda.";
  }
  if (code === 400) return "Revisa los datos ingresados e inténtalo de nuevo.";
  return null;
}

function translateByMessage(lower: string): string | null {
  if (
    lower.includes("locked") ||
    lower.includes("full") ||
    lower.includes("maxclients")
  ) {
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
  return null;
}

export function translateConnectionError(
  err: unknown,
  context: ErrorContext,
): string {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (rawMessage && looksLikeSpanishMessage(rawMessage)) {
    return rawMessage;
  }

  const lower = rawMessage.toLowerCase();
  const byCode = translateByCode(extractErrorCode(err), lower, context);
  if (byCode) return byCode;

  const byMessage = translateByMessage(lower);
  if (byMessage) return byMessage;

  return context === "reconnect"
    ? "No se pudo retomar la sesión anterior."
    : "Ocurrió un error al conectar con la sala. Inténtalo de nuevo.";
}
