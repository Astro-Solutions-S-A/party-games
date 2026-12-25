import { joinPlayer, createRoomAs } from "./layout-common.mjs";
import { resolveSelectedEngines, startServerIfNeeded } from "./layout-helpers.mjs";

const GAMES = [
  { label: "Impostor" },
  { label: "El número" },
  { label: "La Onda" },
  { label: "21 Mentiroso" },
];
const CONFIG_TEXT = "Configuración de la partida";
const WAITING_CONFIG_TEXT = "El anfitrión está configurando…";
const FALLBACK_TEXT = "Juego no disponible";
const TIMEOUT_MS = 3000;

async function selectGame(page, label) {
  await page.locator(".game-card", { hasText: label }).click();
  await page.locator(".game-card.is-selected", { hasText: label }).waitFor();
}

// Watches for the fallback card for the whole run (it may flash briefly).
async function watchFallback(page) {
  await page.addInitScript((text) => {
    window.__fallbackSeen = false;
    const check = () => {
      if (document.body?.innerText.includes(text)) window.__fallbackSeen = true;
    };
    new MutationObserver(check).observe(document, {
      subtree: true, childList: true, characterData: true,
    });
  }, FALLBACK_TEXT);
}

async function assertNoFallback(member, who) {
  const seen = await member.page.evaluate(() => window.__fallbackSeen);
  if (seen) throw new Error(`${who} saw "${FALLBACK_TEXT}"`);
}

async function runScenario(browser, engine, baseUrl, game, order) {
  const names = ["Ana", "Bruno", "Carla"];
  const ctxs = [];
  const pages = [];
  for (const _ of names) {
    const ctx = await browser.newContext(engine.contextOptions);
    ctxs.push(ctx);
    const page = await ctx.newPage();
    await watchFallback(page);
    pages.push(page);
  }
  const [host, bruno, carla] = pages;
  const tag = `${engine.name}/${game.label}/${order}`;
  try {
    const code = await createRoomAs(host, baseUrl, names[0]);
    if (order === "before-join") {
      await selectGame(host, game.label);
      await joinPlayer(bruno, baseUrl, names[1], code);
      await joinPlayer(carla, baseUrl, names[2], code);
    } else {
      await joinPlayer(bruno, baseUrl, names[1], code);
      await joinPlayer(carla, baseUrl, names[2], code);
      await selectGame(host, game.label);
    }
    await host.getByText("3 conectados").waitFor();
    await host.getByRole("button", { name: "Empezar partida" }).click();
    await host.getByText(CONFIG_TEXT).waitFor({ timeout: TIMEOUT_MS });
    for (const page of [bruno, carla]) {
      await page.getByText(WAITING_CONFIG_TEXT).waitFor({ timeout: TIMEOUT_MS });
      await page.locator(".scoreboard-list").waitFor({ state: "visible", timeout: TIMEOUT_MS });
    }
    for (const page of pages) {
      await assertNoFallback({ page }, `${tag}`);
    }
    console.log(`PASS ${tag}`);
  } finally {
    await Promise.all(ctxs.map((c) => c.close()));
  }
}

// A member joins while the host is already on the config screen.
async function runLateJoin(browser, engine, baseUrl) {
  const ctxs = [];
  const mk = async () => {
    const ctx = await browser.newContext(engine.contextOptions);
    ctxs.push(ctx);
    const page = await ctx.newPage();
    await watchFallback(page);
    return page;
  };
  const [host, bruno, carla, dani] = [await mk(), await mk(), await mk(), await mk()];
  const tag = `${engine.name}/late-join`;
  try {
    const code = await createRoomAs(host, baseUrl, "Ana");
    await joinPlayer(bruno, baseUrl, "Bruno", code);
    await joinPlayer(carla, baseUrl, "Carla", code);
    await selectGame(host, "El número");
    await host.getByText("3 conectados").waitFor();
    await host.getByRole("button", { name: "Empezar partida" }).click();
    await host.getByText(CONFIG_TEXT).waitFor({ timeout: TIMEOUT_MS });
    await joinPlayer(dani, baseUrl, "Dani", code, "body");
    await dani.getByText(WAITING_CONFIG_TEXT).waitFor({ timeout: TIMEOUT_MS });
    await dani.locator(".scoreboard-list").waitFor({ state: "visible", timeout: TIMEOUT_MS });
    for (const page of [host, bruno, carla, dani]) {
      await assertNoFallback({ page }, tag);
    }
    console.log(`PASS ${tag}`);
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
        for (const game of GAMES) {
          for (const order of ["before-join", "after-join"]) {
            try {
              await runScenario(browser, engine, server.baseUrl, game, order);
            } catch (err) {
              failed = true;
              console.error(`FAIL ${engine.name}/${game.label}/${order}: ${err.message.split("\n")[0]}`);
            }
          }
        }
        try {
          await runLateJoin(browser, engine, server.baseUrl);
        } catch (err) {
          failed = true;
          console.error(`FAIL ${engine.name}/late-join: ${err.message.split("\n")[0]}`);
        }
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
