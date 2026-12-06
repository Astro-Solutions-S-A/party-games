import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
export const ARTIFACTS_DIR = path.join(REPO_ROOT, "layout-artifacts");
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

export function resolveSelectedEngines() {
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

export async function startServerIfNeeded() {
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

export async function verifyScreen(runCtx, page, screenName, { expectHeader = false } = {}) {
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
