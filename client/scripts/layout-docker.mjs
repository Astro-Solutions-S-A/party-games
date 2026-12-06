import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const require = createRequire(import.meta.url);

// The image tag must match the installed Playwright so its bundled browsers are compatible.
const version = require("playwright/package.json").version;
const image = process.env.LAYOUT_DOCKER_IMAGE ?? `mcr.microsoft.com/playwright:v${version}-noble`;

if (!fs.existsSync(path.join(REPO_ROOT, "server/dist/index.js"))) {
  console.error("Missing server/dist. Run: cd server && npm run build");
  process.exit(1);
}

// Optional first argument selects another script, e.g. scripts/e2e-start-game.mjs.
const script = process.argv[2] ?? "scripts/layout-check.mjs";
const uid = process.getuid?.() ?? 1000;
const gid = process.getgid?.() ?? 1000;
const passthrough = ["LAYOUT_CHECK_ENGINES"].filter((k) => process.env[k]).flatMap((k) => ["-e", `${k}=${process.env[k]}`]);
const args = [
  "run", "--rm", "--init", "--ipc=host",
  "--user", `${uid}:${gid}`,
  "-e", "HOME=/tmp",
  ...passthrough,
  "-v", `${REPO_ROOT}:/work`,
  "-w", "/work/client",
  image,
  "node", script,
];
console.log(`docker ${args.join(" ")}`);
const result = spawnSync("docker", args, { stdio: "inherit" });
process.exit(result.status ?? 1);
