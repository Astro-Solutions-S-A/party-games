export const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ROOM_CODE_LENGTH = 4;

export function randomRoomCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export async function generateUniqueRoomCode(
  isTaken: (code: string) => boolean | Promise<boolean>,
  options?: { maxAttempts?: number; random?: () => number },
): Promise<string> {
  const maxAttempts = options?.maxAttempts ?? 100;
  const random = options?.random ?? Math.random;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = randomRoomCode(random);
    if (!(await isTaken(candidate))) {
      return candidate;
    }
  }

  throw new Error("No se pudo generar un código de sala único.");
}

export class RoomCodeRegistry {
  private readonly activeCodes = new Set<string>();

  has(code: string): boolean {
    return this.activeCodes.has(code);
  }

  reserve(code: string): boolean {
    if (this.activeCodes.has(code)) {
      return false;
    }
    this.activeCodes.add(code);
    return true;
  }

  release(code: string): void {
    this.activeCodes.delete(code);
  }

  clear(): void {
    this.activeCodes.clear();
  }

  get size(): number {
    return this.activeCodes.size;
  }
}

export const globalRoomCodeRegistry = new RoomCodeRegistry();
