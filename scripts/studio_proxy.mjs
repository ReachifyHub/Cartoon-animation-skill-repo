import http from "node:http";
import net from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENTRY = process.argv[2] || "examples/pirate_ship/index.ts";
const PROXY_PORT = Number(process.env.PORT || 3000);
const STUDIO_PORT = Number(process.env.REMOTION_STUDIO_PORT || 3001);

// Best-effort asset fetch (skips files that already exist)
spawnSync(process.execPath, [join(ROOT, "scripts/fetch_assets.mjs")], {
  cwd: ROOT,
  stdio: "inherit",
});

const remotionBin = join(ROOT, "node_modules/@remotion/cli/remotion-cli.js");
const studio = spawn(
  process.execPath,
  [
    remotionBin,
    "studio",
    ENTRY,
    "--port",
    String(STUDIO_PORT),
    "--ipv4",
    "--no-open",
    "--disable-ask-ai",
    "--force-new",
  ],
  {
    cwd: ROOT,
    stdio: "inherit",
  },
);

const normalizeHeaders = (rawHeaders) => {
  const headers = { ...rawHeaders };
  if (typeof headers.origin === "string") {
    try {
      const originUrl = new URL(headers.origin);
      const forwardedHost = headers["x-forwarded-host"];
      if (
        originUrl.hostname === "localhost" ||
        originUrl.hostname === "127.0.0.1" ||
        originUrl.hostname.endsWith(".run.app") ||
        forwardedHost === originUrl.host
      ) {
        headers.host = originUrl.host;
      }
    } catch {
      // Ignore malformed origin
    }
  }
  return headers;
};

const forwardRequest = (req, res, attempt = 0) => {
  const headers = normalizeHeaders(req.headers);
  const proxyReq = http.request(
    {
      hostname: "127.0.0.1",
      port: STUDIO_PORT,
      path: req.url,
      method: req.method,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on("error", (err) => {
    if (err.code === "ECONNREFUSED" && attempt < 25 && !res.headersSent) {
      setTimeout(() => forwardRequest(req, res, attempt + 1), 150);
      return;
    }
    if (!res.headersSent) {
      res.writeHead(503, { "content-type": "text/plain" });
    }
    if (!res.writableEnded) {
      res.end("Studio is starting...");
    }
  });

  req.pipe(proxyReq);
};

const server = http.createServer((req, res) => {
  forwardRequest(req, res);
});

server.on("upgrade", (req, socket, head) => {
  const upstream = net.connect(STUDIO_PORT, "127.0.0.1", () => {
    const headers = normalizeHeaders(req.headers);
    const headerLines = Object.entries(headers)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`);
    upstream.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headerLines.join("\r\n")}\r\n\r\n`);
    if (head && head.length) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on("error", () => socket.destroy());
  socket.on("error", () => upstream.destroy());
});

server.listen(PROXY_PORT, "0.0.0.0", () => {
  console.log(`Studio proxy listening on http://0.0.0.0:${PROXY_PORT} -> 127.0.0.1:${STUDIO_PORT}`);
});

const shutdown = (signal) => {
  server.close();
  if (!studio.killed) {
    studio.kill(signal || "SIGTERM");
  }
  process.exit(0);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
studio.on("exit", (code) => {
  server.close();
  process.exit(code ?? 0);
});
