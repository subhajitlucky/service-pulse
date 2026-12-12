import { readFileSync } from "node:fs";
import { clean } from "../public/metrics.js";

export const data = JSON.stringify(
  clean(JSON.parse(readFileSync(new URL("../service-usage.json", import.meta.url)))),
);

export default function usage(req, res) {
  res.setHeader("Content-Type", "application/json");
  res.end(data);
}
