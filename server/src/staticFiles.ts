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

type ResolvedStaticTarget =
  | { status: "ok"; filePath: string }
  | { status: "forbidden" }
  | { status: "not_found" };

function decodeRequestPathname(rawUrl: string): string | null {
  try {
    return decodeURIComponent(rawUrl.split("?")[0] || "/");
  } catch {
    return null;
  }
}

function isPassthroughRoute(pathname: string): boolean {
  return pathname.startsWith("/matchmake") || pathname.startsWith("/api");
}

function resolveStaticTarget(
  resolvedRoot: string,
  indexHtmlPath: string,
  pathname: string,
): ResolvedStaticTarget {
  const relativePath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  const candidatePath = path.resolve(resolvedRoot, relativePath);

  if (
    candidatePath !== resolvedRoot &&
    !candidatePath.startsWith(resolvedRoot + path.sep)
  ) {
    return { status: "forbidden" };
  }

  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return { status: "ok", filePath: candidatePath };
  }
  if (!path.extname(pathname)) {
    return { status: "ok", filePath: indexHtmlPath };
  }
  return { status: "not_found" };
}

function writeResponseHeaders(
  res: ServerResponse,
  filePath: string,
  indexHtmlPath: string,
  pathname: string,
): void {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
  res.setHeader("Content-Type", contentType);
  if (filePath === indexHtmlPath) {
    res.setHeader("Cache-Control", "no-cache");
  } else if (pathname.startsWith("/assets/")) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
}

function streamStaticFile(res: ServerResponse, filePath: string): void {
  const stream = fs.createReadStream(filePath);
  stream.on("error", () => {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.end("Internal Server Error");
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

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

    const pathname = decodeRequestPathname(req.url ?? "/");
    if (pathname === null) {
      res.statusCode = 400;
      res.end("Bad Request");
      return;
    }

    if (isPassthroughRoute(pathname) || !fs.existsSync(indexHtmlPath)) {
      next();
      return;
    }

    const resolved = resolveStaticTarget(resolvedRoot, indexHtmlPath, pathname);
    if (resolved.status === "forbidden") {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (resolved.status === "not_found") {
      res.statusCode = 404;
      res.end("Not Found");
      return;
    }

    writeResponseHeaders(res, resolved.filePath, indexHtmlPath, pathname);
    if (method === "HEAD") {
      res.statusCode = 200;
      res.end();
      return;
    }

    streamStaticFile(res, resolved.filePath);
  };
}
