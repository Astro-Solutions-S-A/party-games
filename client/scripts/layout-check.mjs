import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const VIEWPORT = { width: 360, height: 640 };
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");
const ARTIFACTS_DIR = path.join(REPO_ROOT, "layout-artifacts");
const SERVER_ENTRY = path.join(REPO_ROOT, "server/dist/index.js");

function resolveChromiumPath() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    "No Chromium executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH.",
  );
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // Server still starting
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}/api/health`);
}

async function startServerIfNeeded() {
  if (process.env.LAYOUT_CHECK_URL) {
    const baseUrl = process.env.LAYOUT_CHECK_URL.replace(/\/$/, "");
    await waitForHealth(baseUrl);
    return { baseUrl, stop: async () => {} };
  }
  if (!fs.existsSync(SERVER_ENTRY)) {
    throw new Error(`Missing built server entry at ${SERVER_ENTRY}`);
  }
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [SERVER_ENTRY], {
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });
  try {
    await waitForHealth(baseUrl);
  } catch (err) {
    child.kill("SIGTERM");
    throw new Error(`${err.message}\n${stderr}`);
  }
  const stop = async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 200));
    }
  };
  return { baseUrl, stop };
}

async function measurePageLayout(page) {
  return page.evaluate(() => {
    const width = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gutterRaw = getComputedStyle(document.documentElement)
      .getPropertyValue("--page-gutter")
      .trim();
    const gutterPx = gutterRaw.endsWith("rem")
      ? parseFloat(gutterRaw) * rootFontSize
      : parseFloat(gutterRaw);

    const content = document.querySelector("[data-app-shell-content]");
    const contentRect = content ? content.getBoundingClientRect() : null;
    const header = document.querySelector(".room-header");
    let headerMetrics = null;

    if (header) {
      const controls = Array.from(
        header.querySelectorAll(".room-code-chip, .room-round-pill, button"),
      )
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.textContent ?? "").trim(),
            left: r.left,
            right: r.right,
            height: r.height,
          };
        })
        .sort((a, b) => a.left - b.left);

      headerMetrics = {
        scrollWidth: header.scrollWidth,
        clientWidth: header.clientWidth,
        controls,
      };
    }

    return {
      width,
      scrollWidth,
      gutterRaw,
      gutterPx,
      contentLeft: contentRect ? contentRect.left : null,
      contentRightInset: contentRect ? width - contentRect.right : null,
      headerMetrics,
    };
  });
}

function assertHeaderMetrics(screenName, metrics, viewportWidth) {
  if (!metrics) {
    throw new Error(`[${screenName}] Expected .room-header to be present`);
  }
  if (metrics.scrollWidth > metrics.clientWidth + 0.5) {
    throw new Error(
      `[${screenName}] .room-header overflows (${metrics.scrollWidth} > ${metrics.clientWidth})`,
    );
  }
  for (let i = 0; i < metrics.controls.length; i += 1) {
    const ctrl = metrics.controls[i];
    if (ctrl.left < -0.5 || ctrl.right > viewportWidth + 0.5) {
      throw new Error(
        `[${screenName}] Header control "${ctrl.text}" outside [0, ${viewportWidth}]: [${ctrl.left}, ${ctrl.right}]`,
      );
    }
    if (ctrl.height > 42) {
      throw new Error(
        `[${screenName}] Header control "${ctrl.text}" wrapped unexpectedly (height=${ctrl.height})`,
      );
    }
    const prev = metrics.controls[i - 1];
    if (prev && prev.right > ctrl.left + 0.5) {
      throw new Error(
        `[${screenName}] Header controls overlap: "${prev.text}" (${prev.right}) and "${ctrl.text}" (${ctrl.left})`,
      );
    }
  }
}

async function verifyScreen(page, screenName, { expectHeader = false } = {}) {
  await page.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      ),
  );
  const metrics = await measurePageLayout(page);

  if (metrics.scrollWidth > VIEWPORT.width) {
    throw new Error(
      `[${screenName}] Horizontal overflow: scrollWidth=${metrics.scrollWidth} > ${VIEWPORT.width}`,
    );
  }
  if (Math.abs(metrics.gutterPx - 16) > 0.5) {
    throw new Error(
      `[${screenName}] Expected --page-gutter to compute to 16px, got ${metrics.gutterRaw} (${metrics.gutterPx}px)`,
    );
  }
  if (
    metrics.contentLeft === null ||
    Math.abs(metrics.contentLeft - metrics.gutterPx) > 0.5 ||
    Math.abs(metrics.contentRightInset - metrics.gutterPx) > 0.5
  ) {
    throw new Error(
      `[${screenName}] Content inset mismatch: left=${metrics.contentLeft}, right=${metrics.contentRightInset}, expected=${metrics.gutterPx}`,
    );
  }
  if (expectHeader || metrics.headerMetrics) {
    assertHeaderMetrics(screenName, metrics.headerMetrics, VIEWPORT.width);
  }

  const filePath = path.join(ARTIFACTS_DIR, `${screenName}.png`);
  await page.screenshot({ path: filePath, fullPage: true });
  console.log(
    `OK ${screenName}: scrollWidth=${metrics.scrollWidth}, inset=${metrics.contentLeft}/${metrics.contentRightInset}px`,
  );
}

async function joinPlayer(page, baseUrl, name, roomCode) {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: "Unirse a sala" }).click();
  await page.locator("#player-name-input").fill(name);
  await page.locator("#room-code-input").fill(roomCode);
  await page.getByRole("button", { name: "Unirse a sala" }).click();
  await page.locator(".room-code-big").waitFor({ state: "visible" });
}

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
    const isImpostor = await players[i].page
      .getByText("Eres el IMPOSTOR")
      .isVisible();
    if (isImpostor) return i;
  }
  throw new Error("Could not identify the impostor among the 3 players");
}

async function runGameFlow(players, baseUrl) {
  const [ana, bruno, carla] = players;
  await ana.page.goto(baseUrl, { waitUntil: "networkidle" });
  await ana.page.getByRole("heading", { name: "Party Games" }).waitFor();
  await verifyScreen(ana.page, "01-home");

  await ana.page.locator("#player-name-input").fill(ana.name);
  await ana.page.getByRole("button", { name: "Crear sala" }).click();
  await ana.page.locator(".room-code-big").waitFor({ state: "visible" });
  const roomCode = (await ana.page.locator(".room-code-big").textContent()).trim();

  await joinPlayer(bruno.page, baseUrl, bruno.name, roomCode);
  await joinPlayer(carla.page, baseUrl, carla.name, roomCode);
  await ana.page.getByText("3 conectados").waitFor();
  await verifyScreen(ana.page, "02-lobby", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Empezar partida" }).click();
  await ana.page.getByText("Configuración de la partida").waitFor();
  await verifyScreen(ana.page, "03-config", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Comenzar ronda" }).click();
  await ana.page.getByText("Aporta al pozo secreto").waitFor();
  await verifyScreen(ana.page, "04-submission", { expectHeader: true });

  await submitWord(ana.page, "Aeropuerto");
  await submitWord(bruno.page, "Montaña");
  await submitWord(carla.page, "Biblioteca");

  for (const player of players) {
    await player.page.getByText("Orden de turnos").waitFor();
  }
  await verifyScreen(ana.page, "05-turns", { expectHeader: true });

  await ana.page.getByRole("button", { name: "Salir" }).click();
  await ana.page.getByRole("button", { name: "¿Salir?" }).waitFor();
  await verifyScreen(ana.page, "05b-turns-header-confirm", {
    expectHeader: true,
  });
  await ana.page.locator(".room-code-chip").click();

  await runVotingAndResults(players);
}

async function runVotingAndResults(players) {
  const [ana, bruno, carla] = players;
  const impostorIdx = await detectImpostorIndex(players);

  await ana.page.getByRole("button", { name: /^Votar \(/ }).click();
  await bruno.page.getByRole("button", { name: /^Votar \(/ }).click();
  for (const player of players) {
    await player.page.getByText("¿Quién es el impostor?").waitFor();
  }
  await verifyScreen(ana.page, "06-voting", { expectHeader: true });

  await castVoteFor(ana.page, bruno.name);
  await castVoteFor(bruno.page, carla.name);
  await castVoteFor(carla.page, ana.name);
  for (const player of players) {
    await player.page.getByText("¡Empate! Segunda votación").waitFor();
  }
  await verifyScreen(ana.page, "07-revote", { expectHeader: true });

  const impostor = players[impostorIdx];
  const crew = players.filter((_, idx) => idx !== impostorIdx);
  await castVoteFor(crew[0].page, impostor.name);
  await castVoteFor(crew[1].page, impostor.name);
  await castVoteFor(impostor.page, crew[0].name);

  await impostor.page.getByText("Tu última oportunidad").waitFor();
  await verifyScreen(impostor.page, "08-impostor-guess", {
    expectHeader: true,
  });

  await impostor.page.locator("#impostor-guess-input").fill("Respuesta falsa");
  await impostor.page.getByRole("button", { name: "Intentar adivinar" }).click();
  await ana.page.getByText("Resultado · Ronda 1").waitFor();
  await verifyScreen(ana.page, "09-results", { expectHeader: true });
}

async function main() {
  fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });
  const executablePath = resolveChromiumPath();
  const { baseUrl, stop } = await startServerIfNeeded();
  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), "party-layout-"));
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-crash-reporter"],
    env: {
      ...process.env,
      HOME: tempHome,
      XDG_CONFIG_HOME: path.join(tempHome, "config"),
      XDG_CACHE_HOME: path.join(tempHome, "cache"),
    },
  });

  try {
    const names = ["Ana", "Bruno", "Carla"];
    const players = [];
    for (const name of names) {
      const context = await browser.newContext({ viewport: VIEWPORT });
      const page = await context.newPage();
      players.push({ name, context, page });
    }
    await runGameFlow(players, baseUrl);
    console.log(`All 360x640 layout checks passed. Screenshots in ${ARTIFACTS_DIR}`);
  } finally {
    await browser.close();
    await stop();
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
