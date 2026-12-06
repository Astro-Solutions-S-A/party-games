import type { GameRoomContext } from "../types.js";
import type { NumeroRuntime } from "./NumeroRuntime.js";

/** Gives a server-generated number to every participant that has none (assigner never submitted). */
export function fillMissingNumbers(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const { minNumber, maxNumber } = ctx.state.numero.config;
  for (const id of runtime.getPlayerIds(ctx)) {
    if (!runtime.numbers.has(id)) {
      const span = maxNumber - minNumber + 1;
      const value = minNumber + Math.min(span - 1, Math.floor(ctx.random() * span));
      runtime.numbers.set(id, { value, assignerId: "" });
    }
  }
}
