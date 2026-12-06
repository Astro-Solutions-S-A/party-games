import type { GameRoomContext } from "../types.js";
import type { NumeroRuntime } from "./NumeroRuntime.js";

/** Gives a server-generated number to every participant that has none (assigner never submitted). */
export function fillMissingNumbers(ctx: GameRoomContext, runtime: NumeroRuntime): void {
  const { minNumber, maxNumber, step } = ctx.state.numero.config;
  for (const id of runtime.getPlayerIds(ctx)) {
    if (!runtime.numbers.has(id)) {
      const count = Math.floor((maxNumber - minNumber) / step) + 1;
      const value = minNumber + step * Math.min(count - 1, Math.floor(ctx.random() * count));
      runtime.numbers.set(id, { value, assignerId: "" });
    }
  }
}
