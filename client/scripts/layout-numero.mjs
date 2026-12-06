import { createRoomAs, joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";
import { runNumeroPlay } from "./layout-numero-play.mjs";

const SECRET = "42";
export const OPTS = { expectHeader: true };
const LONG_QUESTION = Array.from({ length: 31 }, (_, i) => `palabra${i}`).join(" ");

export async function waitForAll(players, fn) {
  await Promise.all(players.map((p) => fn(p.page)));
}

async function applyCustomRange(page, min, max, step) {
  await page.locator("#numero-min").fill(min);
  await page.locator("#numero-max").fill(max);
  await page.locator("#numero-step").fill(step);
}

async function assertNoNativeSpinners(page) {
  const result = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll('input[type="number"]'));
    const rules = Array.from(document.styleSheets).flatMap((sheet) =>
      Array.from(sheet.cssRules).map((rule) => rule.cssText),
    );
    return {
      count: inputs.length,
      plain: inputs.every((el) => getComputedStyle(el).appearance === "textfield"),
      hasPseudoRule: rules.some((text) => text.includes("-webkit-inner-spin-button")),
    };
  });
  if (result.count === 0 || !result.plain || !result.hasPseudoRule) {
    throw new Error(`Native spin buttons not hidden: ${JSON.stringify(result)}`);
  }
}

/** Toggle "Última oportunidad" (default on) and the bonus formula with the current values. */
async function checkLastChanceConfig(runCtx, ana) {
  const toggle = ana.page.locator("#numero-last-chance");
  await toggle.scrollIntoViewIfNeeded();
  if (!(await toggle.isChecked())) throw new Error("Última oportunidad must default to on");
  await ana.page.getByText("Ronda 1: +18, Ronda 5: +10").first().waitFor();
  await verifyScreen(runCtx, ana.page, "n01d-config-last-chance", OPTS);
  await toggle.click();
  await ana.page.waitForFunction(() => !document.querySelector("#numero-last-chance").checked);
  await verifyScreen(runCtx, ana.page, "n01e-config-last-chance-off", OPTS);
  await toggle.click();
  await ana.page.waitForFunction(() => document.querySelector("#numero-last-chance").checked);
}

async function openLobbyAndConfig(runCtx, players, baseUrl) {
  const [ana, bruno, carla] = players;
  const roomCode = await createRoomAs(ana.page, baseUrl, ana.name);
  await joinPlayer(bruno.page, baseUrl, bruno.name, roomCode);
  await joinPlayer(carla.page, baseUrl, carla.name, roomCode);
  await ana.page.getByText("3 conectados").waitFor();
  await ana.page.locator(".game-card", { hasText: "El número" }).click();
  await ana.page.locator(".game-card.is-selected", { hasText: "El número" }).waitFor();
  await verifyScreen(runCtx, ana.page, "n00-lobby-numero-selected", OPTS);

  await ana.page.getByRole("button", { name: "Empezar partida" }).click();
  await ana.page.getByText("Configuración de la partida").waitFor();
  await waitForAll([bruno, carla], (page) =>
    page.getByText("El anfitrión está configurando…").waitFor(),
  );
  await verifyScreen(runCtx, ana.page, "n01-config", OPTS);
  await checkLastChanceConfig(runCtx, ana);

  await ana.page.getByRole("button", { name: "Precio en colones" }).click();
  await ana.page.getByText("100 valores posibles").waitFor();
  await ana.page.getByText(/de 500 en 500/).first().waitFor();
  await verifyScreen(runCtx, ana.page, "n01a-config-stepped-theme", OPTS);
  await bruno.page.locator(".scoreboard-list").waitFor({ state: "visible" });
  await verifyScreen(runCtx, bruno.page, "n01c-config-scoreboard", OPTS);

  await ana.page.getByRole("button", { name: "Personalizado" }).click();
  await ana.page.locator("#numero-custom-label").fill("Peso en kilos");
  await ana.page.getByRole("button", { name: "Guardar" }).click();
  await ana.page.locator(".numero-theme-label", { hasText: "Peso en kilos" }).waitFor();
  await applyCustomRange(ana.page, "0", "100", "3");
  await ana.page.getByText("divisible entre el paso").waitFor();
  await applyCustomRange(ana.page, "0", "100", "2");
  await ana.page.getByRole("button", { name: "Aplicar rango" }).click();
  await ana.page.getByText("51 valores posibles").waitFor();
  await assertNoNativeSpinners(ana.page);
  await verifyScreen(runCtx, ana.page, "n01b-config-custom-theme", OPTS);
  return roomCode;
}

async function assignWithEdit(runCtx, ana) {
  await ana.page.locator("#numero-assign-input").fill("41");
  await ana.page.getByRole("button", { name: "Asignar" }).click();
  await ana.page.getByText(/de 2 en 2/).first().waitFor();
  await ana.page.locator("#numero-assign-input").fill("44");
  await ana.page.getByRole("button", { name: "Asignar" }).click();
  await ana.page.getByText("Le asignaste el número").waitFor();
  await ana.page.locator("strong", { hasText: /^44$/ }).waitFor();
  await verifyScreen(runCtx, ana.page, "n02c-assignment-submitted-editable", OPTS);
  await ana.page.locator("#numero-assign-input").fill(SECRET);
  await ana.page.getByRole("button", { name: "Corregir" }).click();
  await ana.page.locator("strong", { hasText: /^42$/ }).waitFor();
  await verifyScreen(runCtx, ana.page, "n02d-assignment-edited", OPTS);
}

async function inlineQuestionError(runCtx, ana) {
  const input = ana.page.locator("#numero-question-input");
  await input.fill(LONG_QUESTION);
  await ana.page.getByRole("button", { name: "Enviar" }).click();
  const inline = ana.page.locator(".field-error-inline");
  await inline.waitFor({ state: "visible" });
  const gap = await ana.page.evaluate(() => {
    const field = document.querySelector("#numero-question-input").getBoundingClientRect();
    const err = document.querySelector(".field-error-inline").getBoundingClientRect();
    return { delta: err.top - field.bottom, vw: window.innerWidth, right: err.right };
  });
  if (gap.delta < 0 || gap.delta > 80 || gap.right > gap.vw) {
    throw new Error(`Inline feedback not directly below input: ${JSON.stringify(gap)}`);
  }
  await verifyScreen(runCtx, ana.page, "n02b-assignment-inline-error", OPTS);
  await input.fill("¿Eres mayor que yo?");
  await ana.page.getByRole("button", { name: "Enviar" }).click();
  await ana.page.locator(".chip-removable").waitFor();
  await inline.waitFor({ state: "hidden" });
}

async function runAssignment(runCtx, players, baseUrl, roomCode) {
  const [ana, bruno, carla] = players;
  await ana.page.getByRole("button", { name: "Comenzar partida" }).click();
  await waitForAll(players, (page) =>
    page.getByText("Elige un número para otro jugador").waitFor(),
  );
  await verifyScreen(runCtx, ana.page, "n02-assignment", OPTS);
  await inlineQuestionError(runCtx, ana);

  const dani = await runCtx.newPlayer("Dani");
  await joinPlayer(dani.page, baseUrl, dani.name, roomCode, ".numero-theme-bar");
  await dani.page.getByText("Espectador:").waitFor();
  await verifyScreen(runCtx, dani.page, "n02e-assignment-spectator", OPTS);

  await assignWithEdit(runCtx, ana);
  for (const player of [bruno, carla]) {
    await player.page.locator("#numero-assign-input").fill(SECRET);
    await player.page.getByRole("button", { name: "Asignar" }).click();
  }
  return dani;
}

export async function runNumeroFlow(runCtx, players, baseUrl) {
  const roomCode = await openLobbyAndConfig(runCtx, players, baseUrl);
  const spectator = await runAssignment(runCtx, players, baseUrl, roomCode);
  try {
    await runNumeroPlay(runCtx, players, spectator, baseUrl);
  } finally {
    await spectator.context.close();
  }
}
