const RELOAD_MARKER_KEY = "party_games_build_reload_v1";

export interface BuildCheckDeps {
  clientBuildId: string;
  isDev: boolean;
  fetchServerBuildId: () => Promise<string | null>;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  reload: () => void;
}

/**
 * Pure decision: reload only when both ids are known, they differ, and we have
 * not already reloaded for this exact server build (loop guard).
 */
export function shouldReloadForBuild(
  clientId: string,
  serverId: string | null,
  lastReloadTarget: string | null,
  isDev = false,
): boolean {
  if (isDev || !serverId || !clientId) return false;
  if (serverId === clientId) return false;
  return lastReloadTarget !== serverId;
}

/** Returns true when a reload was triggered; callers must then stop. */
export async function reloadIfBuildMismatch(deps: BuildCheckDeps): Promise<boolean> {
  if (deps.isDev) return false;
  let serverId: string | null = null;
  try {
    serverId = await deps.fetchServerBuildId();
  } catch {
    return false;
  }
  let marker: string | null = null;
  try {
    marker = deps.storage.getItem(RELOAD_MARKER_KEY);
  } catch {
    // storage unavailable: fall through without a guard marker
  }
  if (serverId && serverId === deps.clientBuildId) {
    try {
      deps.storage.removeItem(RELOAD_MARKER_KEY);
    } catch {
      // ignore
    }
    return false;
  }
  if (!shouldReloadForBuild(deps.clientBuildId, serverId, marker)) return false;
  try {
    deps.storage.setItem(RELOAD_MARKER_KEY, serverId as string);
  } catch {
    return false; // cannot guard against a loop, so never reload
  }
  deps.reload();
  return true;
}

export async function fetchServerBuildId(baseUrl: string): Promise<string | null> {
  const httpBase = baseUrl.replace(/^ws/, "http").replace(/\/$/, "");
  const res = await fetch(`${httpBase}/api/build`, {
    cache: "no-store",
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) return null;
  const body: unknown = await res.json();
  const id = (body as { buildId?: unknown } | null)?.buildId;
  return typeof id === "string" && id !== "" ? id : null;
}
