import { createRoomAs, joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";

const OPTS = { expectHeader: true };

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForAll(players, fn) {
  await Promise.all(players.map((p) => fn(p.page)));
}

async function findClueGiver(players, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const player of players) {
      const heading = player.page.getByRole("heading", {
        name: "Da una pista en voz alta",
      });
      if (await heading.isVisible()) return player;
    }
    await sleep(100);
  }
  throw new Error("Could not find the La Onda clue-giver");
}

async function setSliderValue(page, value) {
  const slider = page.locator("#onda-spectrum-slider");
  await slider.waitFor({ state: "visible" });
  await slider.fill(String(value));
  await page.getByText(`${value} / 100`).waitFor({ state: "visible" });
}

async function openOndaConfig(runCtx, players, baseUrl) {
  const [ana, bruno, carla] = players;
  const roomCode = await createRoomAs(ana.page, baseUrl, ana.name);
  await joinPlayer(bruno.page, baseUrl, bruno.name, roomCode);
  await joinPlayer(carla.page, baseUrl, carla.name, roomCode);
  await ana.page.getByText("3 conectados").waitFor();

  await ana.page.locator(".game-card", { hasText: "La Onda" }).click();
  await ana.page.locator(".game-card.is-selected", { hasText: "La Onda" }).waitFor();
  await ana.page.getByRole("button", { name: "Empezar partida" }).click();
  await ana.page.getByText("Configuración de la partida").waitFor();
  await waitForAll([bruno, carla], (page) =>
    page.getByText("El anfitrión está configurando…").waitFor(),
  );

  await ana.page.getByRole("button", { name: "Disminuir Rondas" }).click();
  await ana.page.waitForFunction(() => {
    const el = document.querySelector("#onda-rounds");
    return el && el.value === "1";
  });
  await verifyScreen(runCtx, ana.page, "onda-01-config", OPTS);
  return roomCode;
}

async function runFirstTurnWithSpectator(runCtx, players, baseUrl, roomCode) {
  const clueGiver = await findClueGiver(players);
  const guessers = players.filter((p) => p !== clueGiver);
  await clueGiver.page.getByText("Objetivo secreto").waitFor();
  await clueGiver.page
    .getByRole("timer", { name: "Tiempo para dar la pista" })
    .waitFor({ state: "visible" });
  await verifyScreen(runCtx, clueGiver.page, "onda-02-clue-giver", OPTS);

  await guessers[0].page
    .getByRole("timer", { name: "Tiempo para dar la pista" })
    .waitFor({ state: "visible" });
  await guessers[0].page
    .getByText(
      /El tiempo para adivinar empezará cuando .+ pulse el botón o termine la cuenta regresiva\./,
    )
    .waitFor({ state: "visible" });
  await verifyScreen(runCtx, guessers[0].page, "onda-02b-guesser-clue", OPTS);

  const redrawBtn = clueGiver.page.getByRole("button", { name: "Cambiar espectro" });
  await redrawBtn.click();
  const usedBtn = clueGiver.page.getByRole("button", { name: "Cambio de espectro usado" });
  await usedBtn.waitFor({ state: "visible" });
  if (!(await usedBtn.isDisabled())) {
    throw new Error("Redraw spectrum button should be disabled after use");
  }

  await clueGiver.page.getByRole("button", { name: /Ya di mi pista/ }).click();
  await setSliderValue(guessers[0].page, 72);
  await verifyScreen(runCtx, guessers[0].page, "onda-03-guesser-unlocked", OPTS);

  await guessers[0].page.getByRole("button", { name: "Fijar", exact: true }).click();
  await guessers[0].page.getByText("Posición fijada").first().waitFor();
  await guessers[0].page.getByText("1 de 2 fijaron").first().waitFor();
  await verifyScreen(runCtx, guessers[0].page, "onda-04-guesser-locked", OPTS);

  const diana = await runCtx.newPlayer("Diana");
  await joinPlayer(diana.page, baseUrl, diana.name, roomCode, ".onda-match-bar");
  await diana.page.getByText("Espectador:").waitFor();
  await verifyScreen(runCtx, diana.page, "onda-05-spectator", OPTS);

  await setSliderValue(guessers[1].page, 34);
  await guessers[1].page.getByRole("button", { name: "Fijar", exact: true }).click();
  await waitForAll([...players, diana], (page) =>
    page.getByText("¡Objetivo revelado!").waitFor(),
  );
  await guessers[0].page
    .getByText("±3: 20 pts · ±8: 15 · ±15: 10 · ±25: 5")
    .waitFor({ state: "visible", timeout: 3000 });
  await verifyScreen(runCtx, guessers[0].page, "onda-06-reveal", OPTS);
  return diana;
}

async function playQuickTurn(players, guessA, guessB) {
  const clueGiver = await findClueGiver(players, 15000);
  const guessers = players.filter((p) => p !== clueGiver);
  await clueGiver.page.getByRole("button", { name: /Ya di mi pista/ }).click();
  await setSliderValue(guessers[0].page, guessA);
  await guessers[0].page.getByRole("button", { name: "Fijar", exact: true }).click();
  await setSliderValue(guessers[1].page, guessB);
  await guessers[1].page.getByRole("button", { name: "Fijar", exact: true }).click();
  await waitForAll(players, (page) =>
    page.getByText("¡Objetivo revelado!").waitFor(),
  );
}

export async function runOndaFlow(runCtx, players, baseUrl) {
  const [ana] = players;
  const roomCode = await openOndaConfig(runCtx, players, baseUrl);
  await ana.page.getByRole("button", { name: "Comenzar partida" }).click();

  let spectator = null;
  try {
    spectator = await runFirstTurnWithSpectator(runCtx, players, baseUrl, roomCode);
    await playQuickTurn(players, 45, 60);
    await playQuickTurn(players, 25, 80);

    await waitForAll([...players, spectator], (page) =>
      page.getByText("Fin de la partida").waitFor({ timeout: 15000 }),
    );
    await verifyScreen(runCtx, ana.page, "onda-07-results", OPTS);
    await ana.page.getByRole("button", { name: "Detalles de la partida" }).click();
    await ana.page.getByText("Mejor acierto de la partida").waitFor();
    await verifyScreen(runCtx, ana.page, "onda-07b-results-details", OPTS);
  } finally {
    if (spectator) await spectator.context.close();
  }
}
