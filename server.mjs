import http from "node:http";
import { readFile } from "node:fs/promises";
const root = new URL("./", import.meta.url);
const assets = new Map([
  ["index.html", "text/html"],
  ["src/app.mjs", "application/javascript"],
  ["src/color.mjs", "application/javascript"],
  ["src/raster.mjs", "application/javascript"],
  ["src/demo.mjs", "application/javascript"],
  ["src/strings.mjs", "application/javascript"],
  ["src/style.css", "text/css"],
  ["assets/rainline-hero.jpg", "image/jpeg"],
  ["assets/rainline-loop.webp", "image/webp"],
  ["docs/mark.svg", "image/svg+xml"],
]);
const raw = process.env.PORT ?? "4174",
  base = process.env.BASE_PATH ?? "/";
if (!/^\d+$/.test(raw) || +raw > 65535) throw Error("PORT must be 0–65535.");
if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(base))
  throw Error("BASE_PATH must be a slash-terminated simple path.");
const server = http.createServer(async (req, res) => {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  let path;
  try {
    path = new URL(req.url, "http://127.0.0.1").pathname;
  } catch {
    res.writeHead(400).end();
    return;
  }
  const file = path.startsWith(base)
    ? path.slice(base.length) || "index.html"
    : "";
  if (!assets.has(file)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(new URL(file, root));
    res.writeHead(200, {
      "Content-Type": assets.get(file) + "; charset=utf-8",
      "Content-Length": data.length,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(500).end();
  }
});
server.listen(+raw, "127.0.0.1", () =>
  console.log("ColorForge: http://127.0.0.1:" + server.address().port + base),
);
