import type { IncomingMessage, ServerResponse } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server, matchMaker } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { GAME_CATALOG } from "./games/catalog.js";
import { IMPOSTOR_CATEGORIES } from "./games/impostor/categories.js";
import { PartyRoom } from "./rooms/PartyRoom.js";
import { createStaticClientMiddleware } from "./staticFiles.js";

type JsonResponse = ServerResponse & { json(body: unknown): void };

// Use standard HTTP status codes (404/401/500) instead of 52x to prevent
// Cloudflare Tunnel from intercepting matchmaking error responses (ADR-001).
matchMaker.controller.standardHttpStatus = true;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientDistDir = path.resolve(__dirname, "../../client/dist");

const port = Number(process.env.PORT ?? 2567);
const host = process.env.HOST ?? "0.0.0.0";

// Id of the client bundle this server serves (written by the client build).
// Read per request so a redeployed dist is picked up; null when dist is absent.
function readClientBuildId(): string | null {
  try {
    const raw = fs.readFileSync(path.join(clientDistDir, "build-id.json"), "utf8");
    const id = (JSON.parse(raw) as { buildId?: unknown }).buildId;
    return typeof id === "string" && id !== "" ? id : null;
  } catch {
    return null;
  }
}

export function createPartyServer(): Server {
  const gameServer = new Server({
    transport: new WebSocketTransport(),
    express: (app) => {
      app.get("/api/health", (_req: IncomingMessage, res: JsonResponse) => {
        res.json({ ok: true });
      });

      app.get("/api/build", (_req: IncomingMessage, res: JsonResponse) => {
        res.setHeader("Cache-Control", "no-store");
        res.json({ buildId: readClientBuildId() });
      });

      app.get("/api/meta", (_req: IncomingMessage, res: JsonResponse) => {
        res.json({
          roomName: "party",
          games: GAME_CATALOG,
          impostorCategories: IMPOSTOR_CATEGORIES.map((c) => ({
            id: c.id,
            name: c.name,
            entryCount: c.entries.length,
          })),
        });
      });

      app.use(createStaticClientMiddleware(clientDistDir));
    },
  });

  gameServer.define("party", PartyRoom);
  return gameServer;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const gameServer = createPartyServer();
  // Colyseus registers SIGINT/SIGTERM handlers itself (gracefullyShutdown),
  // so redeploys stop cleanly without extra handling here.
  gameServer.listen(port, host).then(() => {
    console.log(`party-games server listening on ${host}:${port}`);
  });
}
