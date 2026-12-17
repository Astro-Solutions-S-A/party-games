import { createRoomAs, joinPlayer } from "./layout-common.mjs";
import { resolveSelectedEngines, startServerIfNeeded } from "./layout-helpers.mjs";

const TIMEOUT_MS = 5000;

async function submitWord(page, word) {
  await page.locator("#secret-entry-input").waitFor({ state: "visible" });
  await page.locator("#secret-entry-input").fill(word);
  await page.getByRole("button", { name: "Enviar" }).click();
}

async function castVoteFor(page, targetName) {
  await page.getByRole("radio", { name: new RegExp(`^${targetName}`) }).click();
  await page.getByRole("button", { name: `Votar por ${targetName}` }).click();
}

async function findImpostor(players) {
  for (const player of players) {
    if (await player.page.getByText("Eres el IMPOSTOR").isVisible()) return player;
  }
  throw new Error("Impostor not found");
}

// Plays an Impostor match to results with a deterministic outcome (crew wins, impostor guesses wrong).
async function playImpostorMatch(players) {
  const [host] = players;
  await host.page.getByRole("button", { name: "Empezar partida" }).click();
  await host.page.getByRole("button", { name: "Comenzar ronda" }).click();
  const words = ["Playa", "Museo", "Bosque"];
  for (const [i, player] of players.entries()) await submitWord(player.page, words[i]);
  for (const player of players) {
    await player.page.getByRole("button", { name: /^Votar \(/ }).waitFor({ timeout: TIMEOUT_MS });
  }
  const impostor = await findImpostor(players);
  const crew = players.filter((p) => p !== impostor);
  await players[0].page.getByRole("button", { name: /^Votar \(/ }).click();
  await players[1].page.getByRole("button", { name: /^Votar \(/ }).click();
  await castVoteFor(crew[0].page, impostor.name);
  await castVoteFor(crew[1].page, impostor.name);
  await castVoteFor(impostor.page, crew[0].name);
  await impostor.page.getByText("Tu última oportunidad").waitFor({ timeout: TIMEOUT_MS });
  await impostor.page.locator("#impostor-guess-input").fill("Respuesta falsa");
  await impostor.page.getByRole("button", { name: "Intentar adivinar" }).click();
  await host.page.getByText("Resultados · Partida 1").waitFor({ timeout: TIMEOUT_MS });
}

async function readScoreboard(page) {
  await page.locator(".scoreboard-list").waitFor({ state: "visible", timeout: TIMEOUT_MS });
  return page.$$eval(".scoreboard-row", (rows) =>
    rows
      .map((row) => `${row.querySelector(".player-name")?.textContent}=${row.querySelector(".points-total")?.textContent}`)
      .sort()
      .join("|"),
  );
}

async function runScenario(browser, engine, baseUrl) {
  const names = ["Ana", "Bruno", "Carla"];
  const ctxs = [];
  const players = [];
  for (const name of names) {
    const context = await browser.newContext(engine.contextOptions);
    ctxs.push(context);
    players.push({ name, page: await context.newPage() });
  }
  const [host, bruno] = players;
  try {
    const code = await createRoomAs(host.page, baseUrl, "Ana");
    await joinPlayer(bruno.page, baseUrl, "Bruno", code);
    await joinPlayer(players[2].page, baseUrl, "Carla", code);
    await host.page.getByText("3 conectados").waitFor();
    await playImpostorMatch(players);

    await host.page.getByRole("button", { name: "Volver a la sala", exact: true }).click();
    await bruno.page.locator(".room-code-big").waitFor({ state: "visible", timeout: TIMEOUT_MS });
    await bruno.page.getByRole("button", { name: "Puntajes" }).click();
    const before = await readScoreboard(bruno.page);
    if (!/=\d*[1-9]\d* pts/.test(before)) throw new Error(`No points in room: ${before}`);

    // Switch game inside the same room; members must not reload.
    await bruno.page.evaluate(() => { window.__noReload = true; });
    await host.page.locator(".game-card", { hasText: "El número" }).click();
    await host.page.getByRole("button", { name: "Empezar partida" }).click();
    await host.page.getByText("Configuración de la partida").waitFor({ timeout: TIMEOUT_MS });
    await bruno.page.getByText("El anfitrión está configurando…").waitFor({ timeout: TIMEOUT_MS });
    const after = await readScoreboard(bruno.page);
    if (after !== before) throw new Error(`Scores changed on switch: ${before} -> ${after}`);
    if (!(await bruno.page.evaluate(() => window.__noReload === true))) {
      throw new Error("Member page reloaded");
    }
    console.log(`PASS ${engine.name}/room-scores-persist (${after})`);
  } finally {
    await Promise.all(ctxs.map((c) => c.close()));
  }
}

async function main() {
  const server = await startServerIfNeeded();
  let failed = false;
  try {
    for (const engine of resolveSelectedEngines()) {
      const browser = await engine.launcher.launch();
      try {
        await runScenario(browser, engine, server.baseUrl);
      } catch (err) {
        failed = true;
        console.error(`FAIL ${engine.name}/room-scores-persist: ${err.message.split("\n")[0]}`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await server.stop();
  }
  process.exit(failed ? 1 : 0);
}

main();
