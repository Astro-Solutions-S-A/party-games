import { createRoomAs, joinPlayer } from "./layout-common.mjs";
import { verifyScreen } from "./layout-helpers.mjs";

const NAMES = ["Ana", "Bruno", "Carla", "Dani", "Elena", "Fran", "Gaby", "Hugo"];
const OPTS = { expectHeader: true };

async function assertInViewport(page, locator, label) {
  await locator.waitFor({ state: "visible" });
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  if (!box || !vp) throw new Error(`Missing box/viewport for ${label}`);
  if (box.y < 0 || box.y + box.height > vp.height + 1) {
    throw new Error(
      `${label} not visible without scrolling: y=${box.y.toFixed(1)}, bottom=${(box.y + box.height).toFixed(1)} > viewport=${vp.height}`,
    );
  }
}

async function assertCollapsedByDefault(page, namePattern = /^Ver todos/) {
  const btn = page.getByRole("button", { name: namePattern });
  await btn.waitFor({ state: "visible" });
  const expanded = await btn.getAttribute("aria-expanded");
  if (expanded !== "false") {
    throw new Error(`Expected ${namePattern} collapsed by default, got aria-expanded="${expanded}"`);
  }
  return btn;
}

async function findVisiblePlayer(players, predicate, label) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    for (const player of players) {
      if (await predicate(player.page)) return player;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Could not find player for ${label}`);
}

async function createEightPlayerRoom(runCtx, baseUrl) {
  const players = [];
  for (const name of NAMES) players.push(await runCtx.newPlayer(name));
  const [host, ...others] = players;
  const code = await createRoomAs(host.page, baseUrl, host.name);
  await Promise.all(others.map((p) => joinPlayer(p.page, baseUrl, p.name, code)));
  await host.page.getByText("8 conectados").waitFor();
  return { players, code };
}

async function resetToFreshRoom(players, baseUrl) {
  await Promise.all(
    players.map(async (p) => {
      await p.page.evaluate(() => localStorage.clear());
    }),
  );
  const [host, ...others] = players;
  const code = await createRoomAs(host.page, baseUrl, host.name);
  await Promise.all(others.map((p) => joinPlayer(p.page, baseUrl, p.name, code)));
  await host.page.getByText("8 conectados").waitFor();
  return code;
}

async function verifyImpostor8p(runCtx, players) {
  const [host, bruno] = players;
  await host.page.getByRole("button", { name: "Empezar partida" }).click();
  await host.page.getByText("Configuración de la partida").waitFor();
  await bruno.page.getByText("El anfitrión está configurando…").waitFor();
  await bruno.page.locator(".scoreboard-list").waitFor({ state: "visible" });

  await host.page.getByRole("button", { name: "Comenzar ronda" }).click();
  await Promise.all(
    players.map(async (p, idx) => {
      await p.page.locator("#secret-entry-input").waitFor({ state: "visible" });
      await p.page.locator("#secret-entry-input").fill(`Palabra${idx}`);
      await p.page.getByRole("button", { name: "Enviar" }).click();
    }),
  );

  const turn = await findVisiblePlayer(
    players,
    (pg) => pg.getByRole("heading", { name: "¡Es tu turno!" }).isVisible(),
    "impostor turn holder",
  );
  const observer = players.find((p) => p !== turn);
  await assertCollapsedByDefault(turn.page);
  await assertCollapsedByDefault(observer.page);

  await assertInViewport(turn.page, turn.page.locator("[data-turn-spotlight]"), "impostor turn spotlight");
  await assertInViewport(turn.page, turn.page.getByRole("button", { name: "Siguiente jugador" }), "impostor Siguiente jugador");
  await assertInViewport(turn.page, turn.page.getByRole("button", { name: /^Votar \(/ }), "impostor turn Votar");
  await verifyScreen(runCtx, turn.page, "ux8p-01-impostor-turn", OPTS);

  await assertInViewport(observer.page, observer.page.locator("[data-turn-spotlight]"), "impostor observer spotlight");
  await assertInViewport(observer.page, observer.page.getByRole("button", { name: /^Votar \(/ }), "impostor observer Votar");
  await verifyScreen(runCtx, observer.page, "ux8p-02-impostor-observer", OPTS);
}

async function finishImpostorForTie(runCtx, players) {
  const [host] = players;
  const impostor = await findVisiblePlayer(
    players,
    (pg) => pg.getByText("Eres el IMPOSTOR").isVisible(),
    "impostor role",
  );
  const crew = players.filter((p) => p !== impostor);

  for (const p of players.slice(0, 5)) {
    const btn = p.page.getByRole("button", { name: /^Votar \(/ });
    if (await btn.isVisible()) await btn.click().catch(() => {});
  }
  await Promise.all(players.map((p) => p.page.getByText("¿Quién es el impostor?").waitFor()));

  await Promise.all([
    ...crew.map(async (p) => {
      await p.page.getByRole("radio", { name: new RegExp(`^${impostor.name}`) }).click();
      await p.page.getByRole("button", { name: `Votar por ${impostor.name}` }).click();
    }),
    (async () => {
      await impostor.page.getByRole("radio", { name: new RegExp(`^${crew[0].name}`) }).click();
      await impostor.page.getByRole("button", { name: `Votar por ${crew[0].name}` }).click();
    })(),
  ]);

  await impostor.page.getByRole("button", { name: /Rendirse/ }).click();
  await host.page.locator("[data-match-results]").waitFor({ state: "visible" });

  const ranks = await host.page.locator(".match-results-rank").allTextContents();
  const ones = ranks.filter((r) => r.trim() === "#1").length;
  if (ones < 2 || !ranks.some((r) => r.trim() === "#8")) {
    throw new Error(`Expected competition tie ranks (#1 x7, #8), got ${JSON.stringify(ranks)}`);
  }
  const detailsBtn = await assertCollapsedByDefault(host.page, "Detalles de la partida");
  await verifyScreen(runCtx, host.page, "ux8p-03-results-tie", OPTS);

  await detailsBtn.click();
  await host.page.getByText("El impostor era").waitFor({ state: "visible" });
  await verifyScreen(runCtx, host.page, "ux8p-03b-results-details", OPTS);
}

async function verifyNumero8p(runCtx, players) {
  const [host, bruno] = players;
  await host.page.getByRole("button", { name: "Volver a la sala" }).click();
  await host.page.locator(".game-card", { hasText: "El número" }).click();
  await host.page.locator(".game-card.is-selected", { hasText: "El número" }).waitFor();
  await host.page.getByRole("button", { name: "Empezar partida" }).click();

  await host.page.getByText("Configuración de la partida").waitFor();
  await bruno.page.getByText("El anfitrión está configurando…").waitFor();
  const boardRanks = await bruno.page.locator(".scoreboard-rank").allTextContents();
  if (boardRanks.filter((r) => r.trim() === "#1").length < 2) {
    throw new Error(`Expected tied ranks in config Scoreboard, got ${JSON.stringify(boardRanks)}`);
  }
  await verifyScreen(runCtx, bruno.page, "ux8p-04-config-scoreboard", OPTS);

  await host.page.getByRole("button", { name: "Comenzar partida" }).click();
  await Promise.all(
    players.map(async (p) => {
      await p.page.locator("#numero-assign-input").waitFor({ state: "visible" });
      await p.page.locator("#numero-assign-input").fill("42");
      await p.page.getByRole("button", { name: "Asignar" }).click();
    }),
  );

  const turn = await findVisiblePlayer(
    players,
    (pg) => pg.getByRole("heading", { name: "¡Es tu turno!" }).isVisible(),
    "numero turn holder",
  );
  const observers = players.filter((p) => p !== turn);
  const observer = observers[0];

  await assertInViewport(turn.page, turn.page.locator("[data-turn-spotlight]"), "numero turn spotlight");
  await assertInViewport(turn.page, turn.page.getByRole("button", { name: "Ya pregunté" }), "numero Ya pregunté");
  await assertInViewport(turn.page, turn.page.getByRole("button", { name: "Adivinar", exact: true }), "numero Adivinar");
  await verifyScreen(runCtx, turn.page, "ux8p-05-numero-turn", OPTS);

  await assertInViewport(observer.page, observer.page.locator("[data-turn-spotlight]"), "numero observer spotlight");
  await assertInViewport(observer.page, observer.page.getByRole("button", { name: /^Siguiente \(/ }), "numero observer Siguiente");
  await verifyScreen(runCtx, observer.page, "ux8p-06-numero-observer", OPTS);

  const expandBtn = await assertCollapsedByDefault(observer.page);
  await expandBtn.click();
  await observer.page.locator(".numero-number-row").nth(7).waitFor({ state: "visible" });
  await verifyScreen(runCtx, observer.page, "ux8p-06b-numero-expanded", OPTS);

  await turn.page.getByRole("button", { name: "Ya pregunté" }).click();
  await turn.page.getByText("Esperando que los demás confirmen").waitFor();
  for (const obs of observers.slice(0, 5)) {
    if (!(await turn.page.getByRole("heading", { name: "¡Es tu turno!" }).isVisible())) break;
    const btn = obs.page.getByRole("button", { name: /^Siguiente \(/ });
    await btn.click({ timeout: 5000 }).catch(() => {});
  }
  await turn.page.getByRole("heading", { name: "¡Es tu turno!" }).waitFor({ state: "hidden" });
  const stillExpanded = await observer.page.getByRole("button", { name: /^Ver todos/ }).getAttribute("aria-expanded");
  if (stillExpanded !== "true") {
    throw new Error(`Expected Ver todos to stay expanded across turn change, got "${stillExpanded}"`);
  }
}

async function verifyOnda8p(runCtx, players, baseUrl) {
  await resetToFreshRoom(players, baseUrl);
  const [host] = players;
  await host.page.locator(".game-card", { hasText: "La Onda" }).click();
  await host.page.locator(".game-card.is-selected", { hasText: "La Onda" }).waitFor();
  await host.page.getByRole("button", { name: "Empezar partida" }).click();
  await host.page.getByText("Configuración de la partida").waitFor();
  await host.page.getByRole("button", { name: "Comenzar partida" }).click();

  const clueGiver = await findVisiblePlayer(
    players,
    (pg) => pg.getByRole("heading", { name: "Da una pista en voz alta" }).isVisible(),
    "onda clue giver",
  );
  const guesser = players.find((p) => p !== clueGiver);

  await assertInViewport(clueGiver.page, clueGiver.page.locator("[data-turn-spotlight]"), "onda clue spotlight");
  await assertInViewport(clueGiver.page, clueGiver.page.getByRole("button", { name: /Ya di mi pista/ }), "onda Ya di mi pista");
  await assertInViewport(clueGiver.page, clueGiver.page.getByRole("button", { name: "Cambiar espectro" }), "onda Cambiar espectro");
  await verifyScreen(runCtx, clueGiver.page, "ux8p-07-onda-clue-giver", OPTS);

  await assertInViewport(guesser.page, guesser.page.locator("[data-turn-spotlight]"), "onda guesser clue spotlight");
  await verifyScreen(runCtx, guesser.page, "ux8p-07b-onda-guesser-clue", OPTS);

  await clueGiver.page.getByRole("button", { name: /Ya di mi pista/ }).click();
  await guesser.page.getByText("0 de 7 fijaron").first().waitFor({ state: "visible" });
  await assertCollapsedByDefault(guesser.page);

  await assertInViewport(guesser.page, guesser.page.locator("[data-turn-spotlight]"), "onda guessing spotlight");
  await assertInViewport(guesser.page, guesser.page.locator("#onda-spectrum-slider"), "onda slider");
  await assertInViewport(guesser.page, guesser.page.getByRole("button", { name: "Fijar", exact: true }), "onda Fijar");
  await verifyScreen(runCtx, guesser.page, "ux8p-08-onda-guesser", OPTS);
}

export async function runUx8pFlow(runCtx, _unusedPlayers, baseUrl) {
  const { players } = await createEightPlayerRoom(runCtx, baseUrl);
  try {
    await verifyImpostor8p(runCtx, players);
    await finishImpostorForTie(runCtx, players);
    await verifyNumero8p(runCtx, players);
    await verifyOnda8p(runCtx, players, baseUrl);
  } finally {
    await Promise.all(players.map((p) => p.context.close()));
  }
}
