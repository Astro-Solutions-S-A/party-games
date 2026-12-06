import type { SavedSession } from "./types.ts";

const SESSION_STORAGE_KEY = "party_games_session_v1";
const PLAYER_NAME_STORAGE_KEY = "party_games_player_name_v1";

export function loadSavedSession(): SavedSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.reconnectionToken !== "string" ||
      record.reconnectionToken.trim() === ""
    ) {
      return null;
    }
    return {
      reconnectionToken: record.reconnectionToken,
      roomCode: typeof record.roomCode === "string" ? record.roomCode : "",
      playerName:
        typeof record.playerName === "string" ? record.playerName : "",
      savedAt: typeof record.savedAt === "number" ? record.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession): void {
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function clearSavedSession(): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions.
  }
}

export function loadSavedPlayerName(): string {
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function savePlayerName(name: string): void {
  try {
    const trimmed = name.trim();
    if (trimmed) {
      window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage restrictions.
  }
}
