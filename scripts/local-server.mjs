// Run the real Worker locally on node:sqlite (no Cloudflare account needed):  node scripts/local-server.mjs
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import worker from "../src/worker.js";
import { makeDb } from "../test/d1shim.js";

const PORT = Number(process.env.PORT || 8787), PUB = new URL("../public/", import.meta.url).pathname;
const env = { DB: makeDb(), MASTER_SECRET: process.env.MASTER_SECRET || "local-dev-secret-change-me-123456", DEMO_MODE: "true", ALLOWED_ORIGINS: "",
  ASSETS: { async fetch(req) {
    let p = new URL(req.url).pathname; if (p === "/") p = "/index.html";
    try {
      const body = await readFile(join(PUB, normalize(p).replace(/^(\.\.[/\\])+/, "")));
      const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png" };
      return new Response(body, { headers: { "Content-Type": types[extname(p)] || "application/octet-stream" } });
    } catch { return new Response("Not found", { status: 404 }); }
  } } };
setInterval(() => worker.scheduled({}, env).catch(console.error), 60000);
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request("http://localhost:" + PORT + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, () => console.log("MOL running on http://localhost:" + PORT));
