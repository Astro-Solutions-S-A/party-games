import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const ARTIFACTS_DIR = path.join(REPO_ROOT, "layout-artifacts");
const SERVER_ENTRY = path.join(REPO_ROOT, "server/dist/index.js");

function buildContextOptions(deviceName, overrides = {}) {
  const descriptor = devices[deviceName];
  if (!descriptor) throw new Error(`Unknown Playwright device: "${deviceName}"`);
  const options = { ...descriptor, ...overrides, reducedMotion: "reduce" };
  delete options.defaultBrowserType;
  return options;
}

const ENGINE_CONFIGS = {
  chromium: {
    name: "chromium",
    launcher: chromium,
    label: "Pixel 7 (360x640)",
    contextOptions: buildContextOptions("Pixel 7", {
      viewport: { width: 360, height: 640 },
      screen: { width: 360, height: 640 },
    }),
  },
  webkit: {
    name: "webkit",
    launcher: webkit,
    label: "iPhone 13 Mini (375x629)",
    contextOptions: buildContextOptions("iPhone 13 Mini"),
  },
};

function resolveSelectedEngines() {
  const raw = process.env.LAYOUT_CHECK_ENGINES?.trim();
  const names = raw
    ? raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    : ["chromium", "webkit"];
  if (names.length === 0) {
    throw new Error("LAYOUT_CHECK_ENGINES must include chromium and/or webkit.");
  }
  return names.map((name) => {
    if (!ENGINE_CONFIGS[name]) {
      throw new Error(`Unsupported engine "${name}". Use chromium and/or webkit.`);
    }
    return ENGINE_CONFIGS[name];
  });
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      server.close(() => resolve(typeof addr === "object" && addr ? addr.port : 0));
    });
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${baseUrl}/api/health`)).ok) return;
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
  return {
    baseUrl,
    stop: async () => {
      if (child.exitCode !== null) return;
      child.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 200));
    },
  };
}

async function waitForSettledTransitions(page) {
  await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(r));
    const finite = document.getAnimations().filter((anim) => {
      const timing = anim.effect?.getComputedTiming?.();
      return !timing || timing.iterations !== Infinity;
    });
    await Promise.allSettled(finite.map((anim) => anim.finished));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function measurePageLayout(page) {
  return page.evaluate(() => {
    const width = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const rootStyle = getComputedStyle(document.documentElement);
    const gutterRaw = rootStyle.getPropertyValue("--page-gutter").trim();
    const gutterPx = gutterRaw.endsWith("rem")
      ? parseFloat(gutterRaw) * parseFloat(rootStyle.fontSize)
      : parseFloat(gutterRaw);
    const content = document.querySelector("[data-app-shell-content]");
    const rect = content ? content.getBoundingClientRect() : null;
    const header = document.querySelector(".room-header");
    let headerMetrics = null;
    if (header) {
      const controls = Array.from(
        header.querySelectorAll(".room-code-chip, .room-round-pill, button"),
      )
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent ?? "").trim(), left: r.left, right: r.right, height: r.height };
        })
        .sort((a, b) => a.left - b.left);
      headerMetrics = { scrollWidth: header.scrollWidth, clientWidth: header.clientWidth, controls };
    }
    return {
      width,
      scrollWidth,
      gutterRaw,
      gutterPx,
      contentLeft: rect ? rect.left : null,
      contentRightInset: rect ? width - rect.right : null,
      contentOpacity: content ? getComputedStyle(content).opacity : null,
      headerMetrics,
    };
  });
}

function collectHeaderErrors(metrics, viewportWidth) {
  if (!metrics) return ["Expected .room-header to be present"];
  const errors = [];
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    errors.push(`.room-header overflows (${metrics.scrollWidth} > ${metrics.clientWidth})`);
  }
  for (let i = 0; i < metrics.controls.length; i += 1) {
    const ctrl = metrics.controls[i];
    if (ctrl.left < -1 || ctrl.right > viewportWidth + 1) {
      errors.push(`Header "${ctrl.text}" outside [0, ${viewportWidth}]: [${ctrl.left.toFixed(1)}, ${ctrl.right.toFixed(1)}]`);
    }
    if (ctrl.height > 42) {
      errors.push(`Header "${ctrl.text}" wrapped unexpectedly (height=${ctrl.height.toFixed(1)})`);
    }
    const prev = metrics.controls[i - 1];
    if (prev && prev.right > ctrl.left + 1) {
      errors.push(`Header overlap: "${prev.text}" (${prev.right.toFixed(1)}) & "${ctrl.text}" (${ctrl.left.toFixed(1)})`);
    }
  }
  return errors;
}

function collectScreenErrors(metrics, expectHeader) {
  const errors = [];
  if (metrics.scrollWidth > metrics.width) {
    errors.push(`Horizontal overflow: scrollWidth=${metrics.scrollWidth} > viewport=${metrics.width}`);
  }
  if (Math.abs(metrics.gutterPx - 16) > 1) {
    errors.push(`Expected --page-gutter=16px, got ${metrics.gutterRaw} (${metrics.gutterPx}px)`);
  }
  if (
    metrics.contentLeft === null ||
    Math.abs(metrics.contentLeft - metrics.gutterPx) > 1 ||
    Math.abs(metrics.contentRightInset - metrics.gutterPx) > 1
  ) {
    errors.push(`Inset mismatch: left=${metrics.contentLeft}, right=${metrics.contentRightInset}, expected=${metrics.gutterPx} (±1px)`);
  }
  if (metrics.contentOpacity !== "1") {
    errors.push(`Expected [data-app-shell-content] opacity="1", got "${metrics.contentOpacity}"`);
  }
  if (expectHeader || metrics.headerMetrics) {
    errors.push(...collectHeaderErrors(metrics.headerMetrics, metrics.width));
  }
  return errors;
}

async function verifyScreen(runCtx, page, screenName, { expectHeader = false } = {}) {
  await waitForSettledTransitions(page);
  const metrics = await measurePageLayout(page);
  const errors = collectScreenErrors(metrics, expectHeader);
  const filePath = path.join(runCtx.outDir, `${screenName}.png`);
  await page.screenshot({ path: filePath, fullPage: true, animations: "disabled" });
  if (errors.length > 0) {
    const detail = errors.join("; ");
    console.error(`[${runCtx.engine}] FAIL ${screenName}: ${detail}`);
    runCtx.failures.push(`[${runCtx.engine}] ${screenName}: ${detail}`);
    return;
  }
  console.log(
    `[${runCtx.engine}] OK ${screenName}: scrollWidth=${metrics.scrollWidth}/${metrics.width}, inset=${metrics.contentLeft.toFixed(1)}/${metrics.contentRightInset.toFixed(1)}px`,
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
    if (await players[i].page.getByText("Eres el IMPOSTOR").isVisible()) return i;
  }
  throw new Error("Could not identify the impostor among the 3 players");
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
  await ana.page.getByText("Aporta al pozo secreto").waitFor();
  await verifyScreen(runCtx, ana.page, "04-submission", { expectHeader: true });

  await submitWord(ana.page, "Aeropuerto");
  await submitWord(bruno.page, "Montaña");
  await submitWord(carla.page, "Biblioteca");

  for (const player of players) await player.page.getByText("Orden de turnos").waitFor();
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
  await ana.page.getByText("Resultado · Ronda 1").waitFor();
  await verifyScreen(runCtx, ana.page, "09-results", { expectHeader: true });
}

async function runEngineSuite(engineConfig, baseUrl) {
  const outDir = path.join(ARTIFACTS_DIR, engineConfig.name);
  fs.mkdirSync(outDir, { recursive: true });
  const runCtx = { engine: engineConfig.name, outDir, failures: [] };
  console.log(`\n=== [${engineConfig.name}] ${engineConfig.label} ===`);

  let browser = null;
  try {
    browser = await engineConfig.launcher.launch({ headless: true });
    const players = [];
    for (const name of ["Ana", "Bruno", "Carla"]) {
      const context = await browser.newContext(engineConfig.contextOptions);
      players.push({ name, context, page: await context.newPage() });
    }
    await runGameFlow(runCtx, players, baseUrl);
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
