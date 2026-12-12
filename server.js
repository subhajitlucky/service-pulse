import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { clean } from "./public/metrics.js";
const data = JSON.stringify(
  clean(
    JSON.parse(readFileSync(new URL("./service-usage.json", import.meta.url))),
  ),
);
const routes = new Map([["/api/usage", ["application/json", data]]]);
for (const file of ["index.html", "style.css", "app.js", "metrics.js"]) {
  routes.set(file === "index.html" ? "/" : "/" + file, [
    file.endsWith(".js")
      ? "text/javascript"
      : file.endsWith("css")
        ? "text/css"
        : "text/html",
    readFileSync(new URL("./public/" + file, import.meta.url)),
  ]);
}
const port = Number(process.env.PORT || 4173);
createServer((req, res) => {
  const [type, body] = routes.get(req.url.split("?")[0]) || [];
  res.writeHead(type ? 200 : 404, {
    "Content-Type": (type || "text/plain") + "; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; object-src 'none'; base-uri 'none'",
  });
  res.end(body ?? "Not found");
}).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
