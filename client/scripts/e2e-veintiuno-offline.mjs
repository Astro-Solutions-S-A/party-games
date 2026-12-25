// A tap on 'Otra' made offline is queued by the SDK and delivered on reconnect. If that
// happens in a later round it must not draw: the player never saw that deal.
import {
  doubleTapDraw,
  openVeintiunoConfig,
  setShortMatch,
  stand,
  startMatch,
} from "./veintiuno-driver.mjs";

const NAMES = ["Ana", "Bruno", "Carla"];
/** A close code the SDK reconnects from and the server treats as a dropped connection. */
const MAY_TRY_RECONNECT = 4010;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * Routes the page's WebSocket so it can be cut and kept down. context.setOffline does
 * not close an open WebSocket in every engine.
 */
async function switchableNetwork(page) {
  const net = { offline: false, drawsSent: 0, sockets: [] };
  await page.routeWebSocket(/.*/, (socket) => {
    if (net.offline) {
      socket.close({ code: MAY_TRY_RECONNECT });
      return;
    }
    const server = socket.connectToServer();
    net.sockets = [socket, server];
    socket.onMessage((message) => {
      if (Buffer.from(message).includes("draw_card")) net.drawsSent += 1;
      server.send(message);
    });
  });
  net.goOffline = async () => {
    net.offline = true;
    await Promise.all(net.sockets.map((s) => s.close({ code: MAY_TRY_RECONNECT })));
  };
  return net;
}

async function playOfflineTap(players, net) {
  const [ana, bruno, carla] = players;
  const lost = carla.page.getByText("Conexión perdida");
  const myCards = carla.page.locator('[aria-label="Tu mano"] .veintiuno-card');

  await net.goOffline();
  await lost.waitFor();
  await ana.page.locator("[data-veintiuno-board] > li", { hasText: carla.name }).getByText("Sin conexión").waitFor();
  await carla.page.getByRole("button", { name: "Otra", exact: true }).click();
  assert(net.drawsSent === 0, "The offline tap reached the server");

  await Promise.all([stand(ana.page), stand(bruno.page)]);
  await ana.page.getByText("Ronda 2/2").waitFor({ timeout: 45000 });
  net.offline = false;
  await carla.page.getByText("Ronda 2/2").waitFor({ timeout: 15000 });
  await lost.waitFor({ state: "detached" });
  // The queued tap is flushed right after rejoining; give the server time to answer.
  await carla.page.waitForTimeout(1000);
  assert(net.drawsSent === 1, `Expected the queued tap to be delivered, got ${net.drawsSent}`);
  const cards = await myCards.count();
  assert(cards === 2, `A tap queued in round 1 drew in round 2: ${cards} cards instead of 2`);
  assert((await carla.page.locator(".banner-danger").count()) === 0, "The queued tap showed an error");

  await doubleTapDraw(carla.page);
}

export async function runOfflineScenario(browser, engine, baseUrl) {
  const players = [];
  for (const name of NAMES) {
    const context = await browser.newContext(engine.contextOptions);
    players.push({ name, context, page: await context.newPage() });
  }
  try {
    const net = await switchableNetwork(players[2].page);
    await openVeintiunoConfig(players, baseUrl);
    await setShortMatch(players[0], 2);
    await startMatch(players);
    await playOfflineTap(players, net);
    console.log(`PASS ${engine.name}/veintiuno-offline-tap`);
  } finally {
    await Promise.all(players.map((p) => p.context.close()));
  }
}
