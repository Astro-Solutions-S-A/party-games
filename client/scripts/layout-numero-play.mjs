import { verifyScreen } from "./layout-helpers.mjs";

const SECRET = "42";
const WRONG_GUESS = "8"; // valid on the 0..100 step-2 range, never the secret
const OPTS = { expectHeader: true };
const TURN_HEADING = { name: "¡Es tu turno!" };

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

async function togglePlayersList(page, shouldExpand) {
  const trigger = page.getByRole("button", { name: /^Ver todos/ });
  await trigger.waitFor({ state: "visible" });
  const expanded = (await trigger.getAttribute("aria-expanded")) === "true";
  if (expanded !== shouldExpand) await trigger.click();
}

async function assertOwnNumberHidden(page) {
  const spotlight = page.locator("[data-spotlight-number]");
  if (await spotlight.isVisible()) {
    const val = (await spotlight.textContent()).trim();
    const isMyTurn = await page.getByRole("heading", TURN_HEADING).isVisible();
    if (isMyTurn && val !== "?") {
      throw new Error(`Own number leaked in spotlight: "${val}"`);
    }
  }
  await togglePlayersList(page, true);
  const own = await page.locator(".numero-number-row.is-me .numero-big-number").textContent();
  if (own.trim() !== "?") throw new Error(`Own number leaked on play screen: "${own}"`);
  await togglePlayersList(page, false);
}

async function assertSpectatorBoard(page) {
  await togglePlayersList(page, true);
  const rows = await page.locator(".numero-number-row .numero-big-number").allTextContents();
  const cleaned = rows.map((t) => t.trim());
  if (cleaned.length !== 3 || cleaned.some((t) => t === "?")) {
    throw new Error(`Spectator should see 3 numbers, got ${JSON.stringify(cleaned)}`);
  }
  if ((await page.locator(".numero-number-row.is-me").count()) !== 0) {
    throw new Error("Spectator must not have a own row");
  }
  if ((await page.getByRole("button", { name: /Siguiente|Adivinar|Ya pregunt/ }).count()) !== 0) {
    throw new Error("Spectator must not have turn actions");
  }
  await togglePlayersList(page, false);
}

/** During the 8 s result window the next holder sees "Sigue tú" and no turn actions or timer. */
async function upcomingHolderWindow(runCtx, candidates) {
  let holder = null;
  for (const p of candidates) {
    if (await p.page.getByRole("heading", { name: "¡Sigues tú!" }).isVisible()) holder = p;
  }
  if (!holder) throw new Error("Upcoming holder should see the pending-turn card");
  if ((await holder.page.getByRole("button", { name: "Ya pregunté" }).count()) !== 0) {
    throw new Error("Turn actions must not be offered during the result window");
  }
  if ((await holder.page.locator('[role="timer"]').count()) !== 0) {
    throw new Error("Turn timer must not run during the result window");
  }
  await verifyScreen(runCtx, holder.page, "n05f-next-turn-pending", OPTS);
  await holder.page.getByRole("heading", TURN_HEADING).waitFor({ timeout: 12000 });
  await holder.page.locator('[role="timer"]').waitFor();
  await verifyScreen(runCtx, holder.page, "n05g-next-turn-started", OPTS);
}

async function wrongGuessTurn(runCtx, players, spectator) {
  const turn = await findTurnPlayer(players);
  const observers = players.filter((p) => p !== turn);
  for (const p of [...players, spectator]) {
    await p.page.getByRole("button", { name: /^Ver todos/ }).waitFor();
  }
  await assertOwnNumberHidden(turn.page);
  await assertSpectatorBoard(spectator.page);
  await verifyScreen(runCtx, turn.page, "n03-play-turn", OPTS);
  await verifyScreen(runCtx, observers[0].page, "n04-play-observer", OPTS);
  await verifyScreen(runCtx, spectator.page, "n04b-play-spectator", OPTS);

  await turn.page.getByRole("button", { name: "Adivinar", exact: true }).click();
  await turn.page.locator("#numero-guess-input").fill("7");
  await turn.page.getByRole("button", { name: "Confirmar" }).click();
  await turn.page.getByText(/de 2 en 2/).first().waitFor();
  await turn.page.locator("#numero-guess-input").fill(WRONG_GUESS);
  await verifyScreen(runCtx, turn.page, "n03b-play-turn-guess-form", OPTS);
  await turn.page.getByRole("button", { name: "Confirmar" }).click();
  await turn.page.getByText("Resultado del intento").waitFor();
  await observers[0].page.getByText("Resultado del intento").waitFor();
  await spectator.page.getByText("Resultado del intento").waitFor();
  await upcomingHolderWindow(runCtx, observers);
  await verifyScreen(runCtx, turn.page, "n05-guess-result-wrong", OPTS);
  await verifyScreen(runCtx, observers[0].page, "n05b-guess-result-observer", OPTS);
  await verifyScreen(runCtx, spectator.page, "n05e-guess-result-spectator", OPTS);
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

/** The player in turn drops (page closed) and returns within the 15 s grace. */
async function graceTurn(runCtx, players, baseUrl) {
  const turn = await findTurnPlayer(players);
  const observer = players.find((p) => p !== turn);
  await turn.page.close();
  await observer.page.getByText("se desconectó").waitFor({ timeout: 12000 });
  await verifyScreen(runCtx, observer.page, "n08-play-grace", OPTS);
  turn.page = await turn.context.newPage();
  await turn.page.goto(baseUrl, { waitUntil: "networkidle" });
  await turn.page.getByRole("heading", TURN_HEADING).waitFor({ timeout: 10000 });
  await observer.page.getByText("se desconectó").waitFor({ state: "hidden" });
  await verifyScreen(runCtx, turn.page, "n08b-play-grace-returned", OPTS);
}

/** Screenshots the "Última oportunidad" final turn (holder and observer) when its banner shows. */
async function shootLastChance(runCtx, players, turn) {
  const banner = turn.page.locator(".banner", { hasText: "Última oportunidad." });
  if (!(await banner.isVisible())) return false;
  const observer = players.find((p) => p !== turn);
  await observer.page.locator(".banner", { hasText: "Última oportunidad." }).waitFor();
  await verifyScreen(runCtx, turn.page, "n05h-last-chance-turn", OPTS);
  await verifyScreen(runCtx, observer.page, "n05i-last-chance-observer", OPTS);
  return true;
}

async function guessUntilResults(runCtx, players) {
  const [ana] = players;
  let screenshotted = false;
  let lastChanceShot = false;
  for (let i = 0; i < 10; i += 1) {
    if (await ana.page.getByText("Fin de la partida").isVisible()) return;
    const turn = await findTurnPlayer(players, 15000).catch(() => null);
    if (!turn) continue;
    if (!lastChanceShot) lastChanceShot = await shootLastChance(runCtx, players, turn);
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

export async function runNumeroPlay(runCtx, players, spectator, baseUrl) {
  const [ana, , carla] = players;
  await wrongGuessTurn(runCtx, players, spectator);
  await askTurn(runCtx, players);

  await carla.page.reload({ waitUntil: "networkidle" });
  await carla.page.getByRole("button", { name: /^Ver todos/ }).waitFor();
  await assertOwnNumberHidden(carla.page);
  await verifyScreen(runCtx, carla.page, "n05d-play-after-reload", OPTS);

  await graceTurn(runCtx, players, baseUrl);
  await guessUntilResults(runCtx, players);
  await waitForAll([...players, spectator], (page) => page.getByText("Fin de la partida").waitFor());
  await verifyScreen(runCtx, ana.page, "n07-results", OPTS);
  await ana.page.getByText("Última oportunidad: el último jugador").waitFor();
  await ana.page.getByRole("button", { name: "Detalles de la partida" }).click();
  await ana.page.locator(".numero-breakdown").first().waitFor();
  await verifyScreen(runCtx, ana.page, "n07d-results-breakdown", OPTS);
  await verifyScreen(runCtx, carla.page, "n07b-results-observer", OPTS);
  await verifyScreen(runCtx, spectator.page, "n07c-results-spectator", OPTS);
}
