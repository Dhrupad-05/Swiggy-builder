import { campus } from "./backend/api.js";
import { bridge } from "./mcp.js";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const port = Number(process.env.PORT || 3100);
createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return res.writeHead(400).end();
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.swiggy.com https://tile.openstreetmap.org blob: data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  );
  if (!["localhost", "127.0.0.1"].includes(req.headers.host?.split(":")[0]))
    return res.writeHead(403).end();
  res.setHeader("Referrer-Policy", "strict-origin");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (url.pathname.startsWith("/campus/"))
      return await campus(req, res, url.pathname.slice(8));
    if (url.pathname.startsWith("/api/"))
      return await bridge(req, res, url, port);
    let file = url.pathname == "/" ? "index.html" : url.pathname.slice(1);
    if (!/^[\w-]+\.(js|css|html|jpg)$/.test(file)) throw Error();
    const files = {
      "leaflet.js": "leaflet/dist/leaflet.js",
      "leaflet.css": "leaflet/dist/leaflet.css",
      "h3.js": "h3-js/dist/browser/h3-js.es.js",
    };
    const data = await readFile(
      files[file] ? "node_modules/" + files[file] : "public/" + file,
    );
    res.setHeader(
      "Content-Type",
      {
        js: "application/javascript",
        html: "text/html",
        css: "text/css",
        jpg: "image/jpeg",
      }[file.split(".")[1]],
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));
