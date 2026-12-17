import { verifyScreen } from "./layout-helpers.mjs";

const OPTS = { expectHeader: true };
const NOTICE = "El anfitrión reinició los puntajes";

/** From the Impostor results screen (scores > 0): lobby reset button, dialog and notice. */
export async function runResetScoresStep(runCtx, players) {
  const [ana, bruno] = players;
  await ana.page.getByRole("button", { name: "Volver a la sala", exact: true }).click();
  await ana.page.locator(".room-code-big").waitFor({ state: "visible" });
  const reset = ana.page.getByRole("button", { name: "Reiniciar puntajes" });
  await reset.waitFor({ state: "visible" });
  if (await reset.isDisabled()) throw new Error("Reset button disabled although scores > 0");
  if ((await bruno.page.getByRole("button", { name: "Reiniciar puntajes" }).count()) !== 0) {
    throw new Error("Non-host sees the reset button");
  }
  await verifyScreen(runCtx, ana.page, "10-lobby-reset-button", OPTS);

  await reset.click();
  await ana.page.getByRole("alertdialog").waitFor({ state: "visible" });
  await verifyScreen(runCtx, ana.page, "11-reset-confirm", OPTS);

  await ana.page.getByRole("button", { name: "Cancelar" }).click();
  await ana.page.getByRole("alertdialog").waitFor({ state: "detached" });
  await reset.click();
  await ana.page.getByRole("button", { name: "Reiniciar", exact: true }).click();
  for (const player of [ana, bruno]) {
    await player.page.getByText(NOTICE).waitFor({ state: "visible", timeout: 3000 });
  }
  await ana.page.waitForFunction(
    () => [...document.querySelectorAll("button")].find((b) => b.textContent === "Reiniciar puntajes")?.disabled === true,
    null,
    { timeout: 3000 },
  );
  await verifyScreen(runCtx, ana.page, "12-reset-notice", OPTS);
}
