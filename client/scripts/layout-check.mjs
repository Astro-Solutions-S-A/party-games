import fs from "node:fs";
import path from "node:path";
import { joinPlayer } from "./layout-common.mjs";
import { runNumeroFlow } from "./layout-numero.mjs";
import { runResetScoresStep } from "./layout-reset.mjs";
import { runOndaFlow } from "./layout-onda.mjs";
import { runUx8pFlow } from "./layout-ux-8p.mjs";
import { runVeintiunoFlow } from "./layout-veintiuno.mjs";
import {
  ARTIFACTS_DIR,
  resolveSelectedEngines,
  startServerIfNeeded,
  verifyScreen,
} from "./layout-helpers.mjs";

async function submitWord(page, word) {
  await page.locator("#secret-entry-input").waitFor({ state: "visible" });
  await page.locator("#secret-entry-input").fill(word);
  await page.getByRole("button", { name: "Enviar" }).click();
}

async function castVoteFor(page, targetName) {
  await page.getByRole("radio", { name: new RegExp(`^${targetName}`) }).click();
  await page.getByRole("button", { name: `Votar por ${targetName}` }).click();
}

async function detectImpostorIndex(players) {
  for (let i = 0; i < players.length; i += 1) {
    if (await players[i].page.getByText("Eres el IMPOSTOR").isVisible()) return i;
  }
  throw new Error("Could not identify the impostor among the 3 players");
}

async function runSubmissionStep(runCtx, players) {
  const [ana, bruno, carla] = players;
  await ana.page.getByText("Aporta al pozo secreto").waitFor();
  await verifyScreen(runCtx, ana.page, "04-submission", { expectHeader: true });

  await submitWord(ana.page, "Aeropuerto, puente, rio, casa");
  await ana.page.waitForFunction(
    () => document.querySelectorAll(".chip-removable").length >= 4,
  );

  await submitWord(ana.page, "Esta frase tiene cinco palabras");
  await ana.page.locator('.banner-danger[role="alert"]').waitFor({ state: "visible" });
  await ana.page.locator(".field-error-inline").waitFor({ state: "visible" });
  const chipCount = await ana.page.locator(".chip-removable").count();
  if (chipCount < 4) {
    throw new Error(`Expected >= 4 removable chips on submission screen, got ${chipCount}`);
  }
  await verifyScreen(runCtx, ana.page, "04b-submission-chips-error", {
    expectHeader: true,
  });

  await ana.page.getByRole("button", { name: "Quitar casa" }).click();
  await ana.page.waitForFunction(
    () => document.querySelectorAll(".chip-removable").length === 3,
  );

  await submitWord(bruno.page, "Montaña");
  await submitWord(carla.page, "Biblioteca");
}

async function runGameFlow(runCtx, players, baseUrl) {
  const [ana, bruno, carla] = players;
  await ana.page.goto(baseUrl, { waitUntil: "networkidle" });
  await ana.page.getByRole("heading", { name: "Party Games" }).waitFor();
  await verifyScreen(runCtx, ana.page, "01-home");

  await ana.page.locator("#player-name-input").fill(ana.name);
  await ana.page.getByRole("button", { name: "Crear sala" }).click();
  await ana.page.locator(".room-code-big").waitFor({ state: "visible" });
  const roomCode = (await ana.page.locator(".room-code-big").textContent()).trim();

  await joinPlayer(bruno.page, baseUrl, bruno.name, roomCode);
  await joinPlayer(carla.page, baseUrl, carla.name, roomCode);
  await ana.page.getByText("3 conectados").waitFor();
  await verifyScreen(runCtx, ana.page, "02-lobby", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Empezar partida" }).click();
  await ana.page.getByText("Configuración de la partida").waitFor();
  await verifyScreen(runCtx, ana.page, "03-config", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Comenzar ronda" }).click();
  await runSubmissionStep(runCtx, players);

  for (const player of players) {
    await player.page.getByRole("button", { name: /^Ver todos/ }).waitFor();
  }
  await verifyScreen(runCtx, ana.page, "05-turns", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Salir", exact: true }).click();
  await ana.page.getByRole("button", { name: "¿Salir?", exact: true }).waitFor();
  await verifyScreen(runCtx, ana.page, "05b-turns-header-confirm", { expectHeader: true });
  await ana.page.locator(".room-code-chip").click();
  await ana.page.getByRole("button", { name: "Salir", exact: true }).waitFor();

  await runVotingAndResults(runCtx, players);
}

async function runVotingAndResults(runCtx, players) {
  const [ana, bruno, carla] = players;
  const impostorIdx = await detectImpostorIndex(players);

  await ana.page.getByRole("button", { name: /^Votar \(/ }).click();
  await bruno.page.getByRole("button", { name: /^Votar \(/ }).click();
  for (const player of players) await player.page.getByText("¿Quién es el impostor?").waitFor();
  await verifyScreen(runCtx, ana.page, "06-voting", { expectHeader: true });

  await castVoteFor(ana.page, bruno.name);
  await castVoteFor(bruno.page, carla.name);
  await castVoteFor(carla.page, ana.name);
  for (const player of players) await player.page.getByText("¡Empate! Segunda votación").waitFor();
  await verifyScreen(runCtx, ana.page, "07-revote", { expectHeader: true });

  const impostor = players[impostorIdx];
  const crew = players.filter((_, idx) => idx !== impostorIdx);
  await castVoteFor(crew[0].page, impostor.name);
  await castVoteFor(crew[1].page, impostor.name);
  await castVoteFor(impostor.page, crew[0].name);

  await impostor.page.getByText("Tu última oportunidad").waitFor();
  await verifyScreen(runCtx, impostor.page, "08-impostor-guess", { expectHeader: true });

  await impostor.page.locator("#impostor-guess-input").fill("Respuesta falsa");
  await impostor.page.getByRole("button", { name: "Intentar adivinar" }).click();
  await ana.page.getByText("Resultados · Partida 1").waitFor();
  await ana.page.getByRole("button", { name: "Nueva partida" }).waitFor();
  await verifyScreen(runCtx, ana.page, "09-results", { expectHeader: true });
  await runResetScoresStep(runCtx, players);
}

async function runEngineSuite(engineConfig, baseUrl) {
  const outDir = path.join(ARTIFACTS_DIR, engineConfig.name);
  fs.mkdirSync(outDir, { recursive: true });
  const runCtx = { engine: engineConfig.name, outDir, failures: [] };
  console.log(`\n=== [${engineConfig.name}] ${engineConfig.label} ===`);

  let browser = null;
  try {
    browser = await engineConfig.launcher.launch({ headless: true });
    runCtx.newPlayer = async (name) => {
      const context = await browser.newContext(engineConfig.contextOptions);
      return { name, context, page: await context.newPage() };
    };
    for (const flow of [
      { name: "impostor", run: runGameFlow, seedPlayers: true },
      { name: "numero", run: runNumeroFlow, seedPlayers: true },
      { name: "onda", run: runOndaFlow, seedPlayers: true },
      { name: "ux-8p", run: runUx8pFlow, seedPlayers: false },
      { name: "veintiuno", run: runVeintiunoFlow, seedPlayers: false },
    ]) {
      console.log(`--- [${engineConfig.name}] flow: ${flow.name}`);
      const players = [];
      if (flow.seedPlayers) {
        for (const name of ["Ana", "Bruno", "Carla"]) {
          const context = await browser.newContext(engineConfig.contextOptions);
          players.push({ name, context, page: await context.newPage() });
        }
      }
      await flow.run(runCtx, players, baseUrl);
      await Promise.all(players.map((p) => p.context.close()));
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[${engineConfig.name}] FAIL runtime: ${message}`);
    runCtx.failures.push(`[${engineConfig.name}] runtime: ${message}`);
  } finally {
    if (browser) await browser.close();
  }
  return runCtx.failures;
}

async function main() {
  const engines = resolveSelectedEngines();
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const { baseUrl, stop } = await startServerIfNeeded();
  const failures = [];
  try {
    for (const engineConfig of engines) {
      failures.push(...(await runEngineSuite(engineConfig, baseUrl)));
    }
  } finally {
    await stop();
  }
  if (failures.length > 0) {
    console.error(`\nLayout check failed with ${failures.length} error(s).`);
    process.exit(1);
  }
  const summary = engines.map((e) => e.name).join(", ");
  console.log(`\nAll layout checks passed (${summary}). Screenshots in ${ARTIFACTS_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
