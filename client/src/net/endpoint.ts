export interface EndpointInputs {
  configured: unknown;
  isDev: boolean;
  location: { protocol: string; hostname: string; origin: string };
}

const DEV_SERVER_PORT = 2567;

/**
 * Resolves the Colyseus endpoint. In production it is the page origin, so the
 * SDK uses wss on https and ws on http with no hardcoded host or port.
 */
export function resolveServerEndpoint({
  configured,
  isDev,
  location,
}: EndpointInputs): string {
  if (typeof configured === "string" && configured.trim().length > 0) {
    return configured.trim();
  }
  if (isDev) {
    return `${location.protocol}//${location.hostname}:${DEV_SERVER_PORT}`;
  }
  return location.origin;
}
