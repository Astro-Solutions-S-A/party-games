interface MapLike<V> {
  forEach?: (cb: (value: V, key: string) => void) => void;
  entries?: () => IterableIterator<[string, V]>;
}

export function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function readNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function readBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function readStringArray(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") {
    return [];
  }
  const iterable = raw as Iterable<unknown>;
  if (typeof (iterable as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function") {
    return Array.from(iterable, (item) => readString(item)).filter(
      (item) => item.length > 0,
    );
  }
  return [];
}

export function readMapEntries<V>(raw: unknown): Array<[string, V]> {
  if (!raw || typeof raw !== "object") {
    return [];
  }
  const mapLike = raw as MapLike<V>;
  if (typeof mapLike.forEach === "function") {
    const out: Array<[string, V]> = [];
    mapLike.forEach((value, key) => {
      out.push([String(key), value]);
    });
    return out;
  }
  if (typeof mapLike.entries === "function") {
    return Array.from(mapLike.entries());
  }
  return Object.entries(raw as Record<string, V>);
}

export function readNumberMap(raw: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [key, value] of readMapEntries<unknown>(raw)) {
    result[key] = readNumber(value, 0);
  }
  return result;
}

export function readObjectList(raw: unknown): Record<string, unknown>[] {
  if (!raw || typeof raw !== "object") return [];
  const iterable = raw as Iterable<Record<string, unknown>>;
  if (typeof iterable[Symbol.iterator] !== "function") return [];
  return Array.from(iterable);
}
