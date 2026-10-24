import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getSession, selectVariant, createSession } from "./session.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");

let server: http.Server | null = null;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
};

function serveStatic(res: http.ServerResponse, filePath: string): void {
  const ext = path.extname(filePath);
  const mime = MIME_TYPES[ext] || "application/octet-stream";

  try {
    const content = fs.readFileSync(filePath, "utf-8");
    res.writeHead(200, { "Content-Type": mime });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

function handleApi(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL
): void {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const pathname = url.pathname;

  // GET /api/session/:id
  if (req.method === "GET" && pathname.startsWith("/api/session/")) {
    const sessionId = pathname.split("/")[3];
    const session = getSession(sessionId);
    if (!session) {
      res.writeHead(404);
      res.end(JSON.stringify({ error: "Session not found" }));
      return;
    }
    res.writeHead(200);
    res.end(
      JSON.stringify({
        id: session.id,
        description: session.description,
        variants: session.variants,
      })
    );
    return;
  }

  // POST /api/select
  if (req.method === "POST" && pathname === "/api/select") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const { sessionId, variantId, feedback, disliked } = JSON.parse(body);
      const success = selectVariant(sessionId, variantId, feedback || "", disliked || []);
      res.writeHead(success ? 200 : 400);
      res.end(JSON.stringify({ success }));
    });
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: "Not found" }));
}

export function startWebServer(port: number = 3847): Promise<string> {
  return new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url || "/", `http://localhost:${port}`);

      // Dev test: /test creates a fresh session and redirects
      if (url.pathname === "/test") {
        const session = createSession("Test comparison", [
          { id: "v1", label: "A", description: "Variant A", html: '<!DOCTYPE html><html><head><style>*{margin:0;box-sizing:border-box}body{background:#0D0D0D;color:#F5F5F7;font-family:-apple-system,system-ui,sans-serif;padding:16px}</style></head><body><h1>Variant A</h1><p>Simple test variant</p></body></html>' },
          { id: "v2", label: "B", description: "Variant B", html: '<!DOCTYPE html><html><head><style>*{margin:0;box-sizing:border-box}body{background:#0D0D0D;color:#F5F5F7;font-family:-apple-system,system-ui,sans-serif;padding:16px}</style></head><body><h1>Variant B</h1><p>Another test variant</p></body></html>' },
        ]);
        res.writeHead(302, { Location: "/?session=" + session.id });
        res.end();
        return;
      }

      if (url.pathname.startsWith("/api/")) {
        handleApi(req, res, url);
        return;
      }

      let filePath = path.join(PUBLIC_DIR, url.pathname);
      if (url.pathname === "/" || url.pathname === "") {
        filePath = path.join(PUBLIC_DIR, "index.html");
      }
      serveStatic(res, filePath);
    });

    server.listen(port, () => {
      resolve(`http://localhost:${port}`);
    });

    server.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EADDRINUSE") {
        resolve(startWebServer(port + 1));
      } else {
        reject(err);
      }
    });
  });
}

export function stopWebServer(): void {
  if (server) {
    server.close();
    server = null;
  }
}
