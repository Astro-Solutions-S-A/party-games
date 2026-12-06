import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

export type HttpMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) => void;

/**
 * Serves built frontend static assets from `distDir` with SPA fallback to index.html,
 * while passing Colyseus matchmaking and API routes through untouched.
 */
export function createStaticClientMiddleware(distDir: string): HttpMiddleware {
  const resolvedRoot = path.resolve(distDir);
  const indexHtmlPath = path.join(resolvedRoot, "index.html");

  return (req, res, next) => {
    const method = req.method ?? "GET";
    if (method !== "GET" && method !== "HEAD") {
      next();
      return;
    }

    const rawUrl = req.url ?? "/";
    let pathname: string;
    try {
      pathname = decodeURIComponent(rawUrl.split("?")[0] || "/");
    } catch {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }

    if (pathname.startsWith("/matchmake") || pathname.startsWith("/api")) {
      next();
      return;
    }

    if (!fs.existsSync(indexHtmlPath)) {
      next();
      return;
    }

    const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const candidatePath = path.resolve(resolvedRoot, relativePath);

    // Prevent directory traversal outside `resolvedRoot`.
    if (
      candidatePath !== resolvedRoot &&
      !candidatePath.startsWith(resolvedRoot + path.sep)
    ) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    let fileToServe: string | null = null;
    if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
      fileToServe = candidatePath;
    } else if (!path.extname(pathname)) {
      // SPA client-side route fallback
      fileToServe = indexHtmlPath;
    }

    if (!fileToServe) {
      res.statusCode = 404;
      res.end("Not Found");
      return;
    }

    const ext = path.extname(fileToServe).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    res.setHeader("Content-Type", contentType);
    if (fileToServe === indexHtmlPath) {
      res.setHeader("Cache-Control", "no-cache");
    } else if (pathname.startsWith("/assets/")) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }

    if (method === "HEAD") {
      res.statusCode = 200;
      res.end();
      return;
    }

    const stream = fs.createReadStream(fileToServe);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end("Internal Server Error");
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  };
}
