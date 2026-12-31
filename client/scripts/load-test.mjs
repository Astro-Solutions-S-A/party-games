// Local load test: adds rooms of simulated players until the server degrades.
// It always starts its own server on localhost, so it can never hit production.
//   node scripts/load-test.mjs [--steps 800,1600,3200] [--hold 15] [--room 16] [--workers 8]
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";

const { values } = parseArgs({
  options: {
    steps: { type: "string", default: "800,1600,3200,4800,6400,9600" },
    hold: { type: "string", default: "15" },
    room: { type: "string", default: "16" },
    workers: { type: "string", default: "8" },
    port: { type: "string", default: "2599" },
  },
});
const steps = values.steps.split(",").map(Number);
const holdSeconds = Number(values.hold);
const playersPerRoom = Number(values.room);
const workerCount = Number(values.workers);

const LIMITS = { pingP95: 200, failureRate: 0.01 };
/** Above this lag the simulated clients, not the server, distort the latencies. */
const GENERATOR_LAG_LIMIT = 50;

const here = path.dirname(fileURLToPath(import.meta.url));
const serverEntry = path.resolve(here, "../../server/dist/index.js");
const endpoint = `http://127.0.0.1:${values.port}`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Lag figures subtract the 10 ms sampling interval of the monitor.
// Preloaded into the server process; reports its own CPU, memory and event loop lag.
const MONITOR = `
import { monitorEventLoopDelay } from "node:perf_hooks";
const loop = monitorEventLoopDelay({ resolution: 10 });
loop.enable();
let cpu = process.cpuUsage(), at = performance.now();
process.on("message", (m) => {
  if (m === "reset") { loop.reset(); cpu = process.cpuUsage(); at = performance.now(); return; }
  const used = process.cpuUsage(cpu);
  process.send({
    cpu: (used.user + used.system) / 10 / (performance.now() - at),
    rssMb: process.memoryUsage.rss() / 1048576,
    lagP99: loop.percentile(99) / 1e6 - 10,
  });
});
process.channel.unref();`;

async function startServer() {
  if (!fs.existsSync(serverEntry)) throw new Error("Build the server first: cd server && npm run build");
  if (await isUp()) throw new Error(`Port ${values.port} is already in use`);
  const child = spawn(
    process.execPath,
    ["--import", `data:text/javascript,${encodeURIComponent(MONITOR)}`, serverEntry],
    {
      env: { ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: values.port },
      stdio: ["ignore", "ignore", "inherit", "ipc"],
    },
  );
  for (let i = 0; i < 50; i++) {
    if (await isUp()) return child;
    await sleep(200);
  }
  child.kill();
  throw new Error("The server did not start");
}

async function isUp() {
  return fetch(`${endpoint}/api/health`).then((r) => r.ok, () => false);
}

function ask(target, message, isReply = () => true) {
  return new Promise((resolve) => {
    const listener = (reply) => {
      if (!isReply(reply)) return;
      target.off("message", listener);
      resolve(reply);
    };
    target.on("message", listener);
    if (target instanceof Worker) target.postMessage(message);
    else target.send(message);
  });
}

function percentile(list, p) {
  if (list.length === 0) return NaN;
  const sorted = Float64Array.from(list).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
}

function summarize(reports, server) {
  const all = (key) => reports.flatMap((r) => r[key]);
  const sum = (key) => reports.reduce((total, r) => total + r[key], 0);
  const errors = {};
  for (const r of reports) {
    for (const [key, n] of Object.entries(r.errors)) errors[key] = (errors[key] ?? 0) + n;
  }
  return {
    players: sum("players"),
    pingP50: percentile(all("pings"), 0.5),
    pingP95: percentile(all("pings"), 0.95),
    pingP99: percentile(all("pings"), 0.99),
    drawP95: percentile(all("draws"), 0.95),
    draws: all("draws").length,
    joinP95: percentile(all("joins"), 0.95),
    joinFailures: sum("joinFailures"),
    drops: sum("drops"),
    matches: sum("matches"),
    cpu: server.cpu,
    rssMb: server.rssMb,
    serverLagP99: server.lagP99,
    generatorLagP99: Math.max(...reports.map((r) => r.lagP99)),
    errors,
  };
}

function verdict(row, target) {
  if (row.generatorLagP99 > GENERATOR_LAG_LIMIT) return "INCONCLUSIVE (clients saturated)";
  const failed = target - row.players + row.drops;
  if (failed / target > LIMITS.failureRate) return "DEGRADED (lost players)";
  if (!(row.pingP95 <= LIMITS.pingP95)) return "DEGRADED (latency)";
  return "ok";
}

async function runStep(workers, server, target, current) {
  const newRooms = Math.round((target - current) / playersPerRoom);
  const reset = () =>
    Promise.all(workers.map((w) => ask(w, { type: "reset" }, (m) => m.type === "reset")));
  await reset();
  await Promise.all(
    workers.map((w, i) => {
      const rooms = Math.floor(newRooms / workers.length) + (i < newRooms % workers.length ? 1 : 0);
      return ask(w, { type: "add", rooms }, (m) => m.type === "added");
    }),
  );
  const report = () =>
    Promise.all(workers.map((w) => ask(w, { type: "report" }, (m) => m.type === "report")));
  const joining = await report();
  await reset();
  server.send("reset");
  await sleep(holdSeconds * 1000);
  const [reports, serverStats] = await Promise.all([report(), ask(server, "report")]);
  // Join figures come from the ramp; everything else from the steady period.
  reports.forEach((r, i) => {
    r.joins = joining[i].joins;
    r.joinFailures += joining[i].joinFailures;
    r.drops += joining[i].drops;
    for (const [key, n] of Object.entries(joining[i].errors)) r.errors[key] = (r.errors[key] ?? 0) + n;
  });
  return summarize(reports, serverStats);
}

const server = await startServer();
const workers = Array.from(
  { length: workerCount },
  () => new Worker(new URL("./load-test-worker.mjs", import.meta.url), { workerData: { endpoint, playersPerRoom } }),
);
const rows = [];
try {
  let current = 0;
  for (const step of steps) {
    const target = Math.round(step / playersPerRoom) * playersPerRoom;
    const row = await runStep(workers, server, target, current);
    current = target;
    row.verdict = verdict(row, target);
    rows.push(row);
    const ms = (n) => `${n.toFixed(1)}ms`;
    console.log(
      `${row.players}/${target} players | ping p50 ${ms(row.pingP50)} p95 ${ms(row.pingP95)} p99 ${ms(row.pingP99)}` +
        ` | draw p95 ${ms(row.drawP95)} (${row.draws}) | join p95 ${ms(row.joinP95)}` +
        ` | cpu ${row.cpu.toFixed(0)}% rss ${row.rssMb.toFixed(0)}MB lag p99 ${ms(row.serverLagP99)}` +
        ` | clients lag p99 ${ms(row.generatorLagP99)} | matches ${row.matches} | ${row.verdict}`,
    );
    if (Object.keys(row.errors).length > 0) console.log("  errors:", JSON.stringify(row.errors));
    if (row.verdict !== "ok") break;
  }
} finally {
  for (const w of workers) w.postMessage({ type: "stop" });
  await Promise.all(workers.map((w) => w.terminate()));
  server.kill("SIGKILL");
}
