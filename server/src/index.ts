import type { IncomingMessage, ServerResponse } from "node:http";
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

export function createPartyServer(): Server {
  const gameServer = new Server({
    transport: new WebSocketTransport(),
    express: (app) => {
      app.get("/api/health", (_req: IncomingMessage, res: JsonResponse) => {
        res.json({ ok: true });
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
