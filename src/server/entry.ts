import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

import { createGameRuntimeConfig } from "./runtimeConfig";

const MAX_REQUEST_BYTES = 64 * 1024;
const staticRoot = resolve(process.cwd(), "dist");
const runtime = createGameRuntimeConfig();

const server = createServer(async (incoming, outgoing) => {
  try {
    const request = await toWebRequest(incoming, runtime.publicOrigin);
    const apiResponse = await runtime.apiServer.handleRequest(request);
    const response = apiResponse ?? await serveStatic(request);
    await writeWebResponse(outgoing, response);
  } catch (error) {
    const status = (error as { status?: unknown })?.status === 413 ? 413 : 500;
    const message = status === 413 ? "Request body is too large." : "Game service failed.";
    await writeWebResponse(outgoing, new Response(JSON.stringify({ error: status === 413 ? "request_too_large" : "game_service_error", message }), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    }));
  }
});
runtime.realtimeGateway.attach(server);

server.listen(runtime.port, runtime.host, () => {
  console.log(JSON.stringify({
    ok: true,
    url: runtime.publicOrigin,
    alchemeExternalAppId: runtime.publicConfig.alcheme.externalAppId,
    alchemePrimaryCircleId: runtime.publicConfig.alcheme.primaryCircleId,
    serverPublicKey: runtime.serverPublicKey,
    ephemeralSigner: runtime.ephemeralSigner
  }));
});

async function toWebRequest(incoming: IncomingMessage, publicOrigin: string) {
  const method = incoming.method || "GET";
  const headers = new Headers();
  for (const [name, value] of Object.entries(incoming.headers)) {
    if (Array.isArray(value)) {
      value.forEach((item) => headers.append(name, item));
    } else if (value !== undefined) {
      headers.set(name, value);
    }
  }
  const body = method === "GET" || method === "HEAD" ? undefined : await readBody(incoming);
  return new Request(new URL(incoming.url || "/", publicOrigin), {
    method,
    headers,
    body
  });
}

async function readBody(incoming: IncomingMessage) {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of incoming) {
    const bytes = typeof chunk === "string" ? new TextEncoder().encode(chunk) : new Uint8Array(chunk);
    total += bytes.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      incoming.destroy();
      throw Object.assign(new Error("request_too_large"), { status: 413 });
    }
    chunks.push(bytes);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function serveStatic(request: Request) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405 });
  }
  const pathname = decodeURIComponent(new URL(request.url).pathname);
  const requestedPath = pathname === "/" ? "index.html" : normalize(pathname).replace(/^[/\\]+/, "");
  let path = resolve(join(staticRoot, requestedPath));
  if (!path.startsWith(`${staticRoot}/`) && path !== staticRoot) {
    return new Response("Not found", { status: 404 });
  }
  try {
    if (!(await stat(path)).isFile()) {
      throw new Error("not_file");
    }
  } catch {
    path = join(staticRoot, "index.html");
  }
  const body = request.method === "HEAD" ? null : await readFile(path);
  return new Response(body, {
    headers: {
      "Content-Type": mimeType(path),
      "Cache-Control": path.endsWith("index.html") ? "no-cache" : "public, max-age=31536000, immutable"
    }
  });
}

async function writeWebResponse(outgoing: ServerResponse, response: Response) {
  const headers = Object.fromEntries(response.headers.entries());
  headers["x-content-type-options"] = "nosniff";
  headers["referrer-policy"] = "same-origin";
  headers["cross-origin-opener-policy"] = "same-origin";
  headers["permissions-policy"] = "camera=(), geolocation=()";
  outgoing.writeHead(response.status, headers);
  if (response.body) {
    outgoing.end(new Uint8Array(await response.arrayBuffer()));
  } else {
    outgoing.end();
  }
}

function mimeType(path: string) {
  switch (extname(path).toLowerCase()) {
    case ".html": return "text/html; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    case ".json": return "application/json; charset=utf-8";
    case ".png": return "image/png";
    case ".jpg":
    case ".jpeg": return "image/jpeg";
    case ".webp": return "image/webp";
    case ".svg": return "image/svg+xml";
    case ".woff2": return "font/woff2";
    case ".mp3": return "audio/mpeg";
    case ".ogg": return "audio/ogg";
    default: return "application/octet-stream";
  }
}
