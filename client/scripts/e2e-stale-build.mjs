import { joinPlayer, createRoomAs } from "./layout-common.mjs";
import { resolveSelectedEngines, startServerIfNeeded } from "./layout-helpers.mjs";

const WAITING_CONFIG_TEXT = "El anfitrión está configurando…";
const FALLBACK_TEXT = "Juego no disponible";
const STALE_ID = "stale-build-id";

// Serves the app bundle with a different embedded build id until `state.stale`
// is cleared, simulating a tab that loaded an older deployment.
async function makeStaleCapable(page, realId) {
  const state = { stale: false, served: 0 };
  await page.route("**/assets/*.js", async (route) => {
    const response = await route.fetch();
    let body = await response.text();
    if (state.stale && body.includes(realId)) {
      state.served++;
      body = body.split(realId).join(STALE_ID);
    }
    await route.fulfill({ response, body });
  });
  return state;
}

async function scenario(browser, engine, baseUrl, realId, kind) {
  const tag = `${engine.name}/stale-${kind}`;
  const ctxs = [];
  const mk = async () => {
    const ctx = await browser.newContext(engine.contextOptions);
    ctxs.push(ctx);
    return ctx.newPage();
  };
  try {
    const [host, bruno, carla] = [await mk(), await mk(), await mk()];
    const stale = await makeStaleCapable(bruno, realId);
    const code = await createRoomAs(host, baseUrl, "Ana");
    if (kind === "join") {
      stale.stale = true;
      await bruno.goto(baseUrl, { waitUntil: "networkidle" });
      await bruno.getByRole("tab", { name: "Unirse a sala" }).click();
      await bruno.locator("#player-name-input").fill("Bruno");
      await bruno.locator("#room-code-input").fill(code);
      const reloaded = bruno.waitForEvent("load");
      await bruno.getByRole("button", { name: "Unirse a sala" }).click();
      await reloaded;
      stale.stale = false;
      await joinPlayer(bruno, baseUrl, "Bruno", code);
    } else {
      await joinPlayer(bruno, baseUrl, "Bruno", code);
      // Reload the member with an old bundle; saved session must rejoin the seat.
      stale.stale = true;
      await bruno.reload({ waitUntil: "networkidle" });
      stale.stale = false;
    }
    await joinPlayer(carla, baseUrl, "Carla", code);
    await host.getByText("3 conectados").waitFor();
    await host.locator(".game-card", { hasText: "El número" }).click();
    await host.locator(".game-card.is-selected", { hasText: "El número" }).waitFor();
    await host.getByRole("button", { name: "Empezar partida" }).click();
    await bruno.getByText(WAITING_CONFIG_TEXT).waitFor({ timeout: 5000 });
    await bruno.locator(".scoreboard-list").waitFor({ state: "visible", timeout: 5000 });
    if (kind === "reconnect" && stale.served === 0) {
      throw new Error("stale bundle was never served");
    }
    if ((await bruno.getByText(FALLBACK_TEXT).count()) > 0) throw new Error("fallback visible");
    console.log(`PASS ${tag}`);
  } finally {
    await Promise.all(ctxs.map((c) => c.close()));
  }
}

async function main() {
  const server = await startServerIfNeeded();
  let failed = false;
  try {
    const { buildId } = await (await fetch(`${server.baseUrl}/api/build`)).json();
    if (!buildId) throw new Error("server reported no build id; build the client first");
    for (const engine of resolveSelectedEngines()) {
      const browser = await engine.launcher.launch();
      try {
        for (const kind of ["reconnect", "join"]) {
          try {
            await scenario(browser, engine, server.baseUrl, buildId, kind);
          } catch (err) {
            failed = true;
            console.error(`FAIL ${engine.name}/stale-${kind}: ${err.message.split("\n")[0]}`);
          }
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
