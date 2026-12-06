import { createRoomAs, joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";

const SECRET = "42";
const WRONG_GUESS = "7";
const OPTS = { expectHeader: true };
const TURN_HEADING = { name: "¡Es tu turno!" };
const LONG_QUESTION = Array.from({ length: 31 }, (_, i) => `palabra${i}`).join(" ");

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForAll(players, fn) {
  await Promise.all(players.map((p) => fn(p.page)));
}

async function findTurnPlayer(players, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const player of players) {
      if (await player.page.getByRole("heading", TURN_HEADING).isVisible()) return player;
    }
    await sleep(100);
  }
  throw new Error("Nobody has the turn");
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
  await waitForAll(players, (page) => page.getByText("Configuración de la partida").waitFor());
  await verifyScreen(runCtx, ana.page, "n01-config", OPTS);
  await verifyScreen(runCtx, bruno.page, "n01c-config-readonly", OPTS);

  await ana.page.getByRole("button", { name: "Personalizado" }).click();
  await ana.page.locator("#numero-custom-label").fill("Peso en kilos");
  await ana.page.getByRole("button", { name: "Guardar" }).click();
  await ana.page.locator(".numero-theme-label", { hasText: "Peso en kilos" }).waitFor();
  await verifyScreen(runCtx, ana.page, "n01b-config-custom-theme", OPTS);
}

async function runAssignment(runCtx, players) {
  const [ana, bruno, carla] = players;
  await ana.page.getByRole("button", { name: "Comenzar partida" }).click();
  await waitForAll(players, (page) =>
    page.getByText("Elige un número para otro jugador").waitFor(),
  );
  await verifyScreen(runCtx, ana.page, "n02-assignment", OPTS);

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

  for (const player of players) {
    await player.page.locator("#numero-assign-input").fill(SECRET);
    await player.page.getByRole("button", { name: "Asignar" }).click();
    await player.page.getByText("Espera a los demás.").or(
      player.page.getByText("Números de los demás"),
    ).first().waitFor();
    if (player === ana) await verifyScreen(runCtx, ana.page, "n02c-assignment-submitted", OPTS);
  }
  void bruno;
  void carla;
}

async function assertOwnNumberHidden(page) {
  const own = await page.locator(".numero-number-row.is-me .numero-big-number").textContent();
  if (own.trim() !== "?") throw new Error(`Own number leaked on play screen: "${own}"`);
}

async function wrongGuessTurn(runCtx, players) {
  const turn = await findTurnPlayer(players);
  const observers = players.filter((p) => p !== turn);
  for (const p of players) await p.page.getByText("Números de los demás").waitFor();
  await assertOwnNumberHidden(turn.page);
  await verifyScreen(runCtx, turn.page, "n03-play-turn", OPTS);
  await verifyScreen(runCtx, observers[0].page, "n04-play-observer", OPTS);

  await turn.page.getByRole("button", { name: "Adivinar", exact: true }).click();
  await turn.page.locator("#numero-guess-input").fill(WRONG_GUESS);
  await verifyScreen(runCtx, turn.page, "n03b-play-turn-guess-form", OPTS);
  await turn.page.getByRole("button", { name: "Confirmar" }).click();
  await turn.page.getByText("Resultado del intento").waitFor();
  await observers[0].page.getByText("Resultado del intento").waitFor();
  await verifyScreen(runCtx, turn.page, "n05-guess-result-wrong", OPTS);
  await verifyScreen(runCtx, observers[0].page, "n05b-guess-result-observer", OPTS);
}

async function askTurn(runCtx, players) {
  const turn = await findTurnPlayer(players);
  const observers = players.filter((p) => p !== turn);
  await verifyScreen(runCtx, observers[0].page, "n06-play-observer-waiting", OPTS);
  await turn.page.getByRole("button", { name: "Ya pregunté" }).click();
  await turn.page.getByText("Esperando que los demás confirmen").waitFor();
  await verifyScreen(runCtx, turn.page, "n06b-play-asked", OPTS);
  const confirm = (p) => p.page.getByRole("button", { name: /^Siguiente \(/ });
  await confirm(observers[0]).waitFor();
  await verifyScreen(runCtx, observers[0].page, "n06c-play-observer-confirm", OPTS);
  for (const observer of observers) {
    const advanced = await turn.page
      .getByText("Esperando que los demás confirmen")
      .waitFor({ state: "hidden", timeout: 700 })
      .then(() => true, () => false);
    if (advanced) break;
    await confirm(observer).click({ timeout: 3000 }).catch(() => {});
  }
  await turn.page.getByText("Esperando que los demás confirmen").waitFor({ state: "hidden" });
}

async function guessUntilResults(runCtx, players) {
  const [ana] = players;
  let screenshotted = false;
  for (let i = 0; i < 10; i += 1) {
    if (await ana.page.getByText("Fin de la partida").isVisible()) return;
    const turn = await findTurnPlayer(players, 15000).catch(() => null);
    if (!turn) continue;
    await turn.page.getByRole("button", { name: "Adivinar", exact: true }).click();
    await turn.page.locator("#numero-guess-input").fill(SECRET);
    await turn.page.getByRole("button", { name: "Confirmar" }).click();
    if (!screenshotted) {
      await turn.page.getByText("¡Acertaste tu número!").waitFor();
      await verifyScreen(runCtx, turn.page, "n05c-guess-result-correct", OPTS);
      screenshotted = true;
    }
    await turn.page.getByRole("heading", TURN_HEADING).waitFor({ state: "hidden" });
    await sleep(150);
  }
}

export async function runNumeroFlow(runCtx, players, baseUrl) {
  const [ana, , carla] = players;
  await openLobbyAndConfig(runCtx, players, baseUrl);
  await runAssignment(runCtx, players);
  await wrongGuessTurn(runCtx, players);
  await askTurn(runCtx, players);

  await carla.page.reload({ waitUntil: "networkidle" });
  await carla.page.getByText("Números de los demás").waitFor();
  await assertOwnNumberHidden(carla.page);
  await verifyScreen(runCtx, carla.page, "n05d-play-after-reload", OPTS);

  await guessUntilResults(runCtx, players);
  await waitForAll(players, (page) => page.getByText("Fin de la partida").waitFor());
  await verifyScreen(runCtx, ana.page, "n07-results", OPTS);
  await verifyScreen(runCtx, carla.page, "n07b-results-observer", OPTS);
}
