import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { clean } from "./public/metrics.js";

const data = JSON.stringify(
  clean(
    JSON.parse(readFileSync(new URL("./service-usage.json", import.meta.url))),
  ),
);
const assets = new URL("./public/", import.meta.url);
const types = {
  js: "text/javascript",
  css: "text/css",
  html: "text/html",
  woff2: "font/woff2",
};
const routes = new Map([["/api/usage", ["application/json", () => data]]]);
for (const file of readdirSync(assets)) {
  const type = types[file.split(".").pop()];
  if (type)
    routes.set(file === "index.html" ? "/" : "/" + file, [
      type,
      () => readFileSync(new URL(file, assets)),
    ]);
}
const port = Number(process.env.PORT || 4173);
createServer((req, res) => {
  const [type, read] = routes.get(req.url.split("?")[0]) || [];
  res.writeHead(type ? 200 : 404, {
    "Content-Type": type || "text/plain",
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; object-src 'none'; base-uri 'none'",
  });
  res.end(read ? read() : "Not found");
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
