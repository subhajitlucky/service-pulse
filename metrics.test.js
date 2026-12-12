import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clean, coverage, summarize, trend } from "./public/metrics.js";
const raw = JSON.parse(
  readFileSync(new URL("./service-usage.json", import.meta.url)),
);
const { days, rows, issues } = clean(raw);
test("one exact duplicate and one conflicting label are excluded", () => {
  assert.equal(rows.length, 239);
  assert.equal(new Set(rows.map((r) => r.service)).size, 8);
  assert.equal(issues.length, 6);
  assert.deepEqual(
    rows
      .filter((r) => r.service === "payments-api" && r.date === "2026-10-19")
      .map((r) => r.requests),
    [95398],
  );
  assert.ok(
    !rows.some((r) => r.service === "web-gateway" && r.date === "2026-10-19"),
  );
});
test("negative cost and null latency leave traffic intact", () => {
  const s = summarize(rows);
  assert.equal(s.priced, 238);
  assert.equal(s.cost, 16713.25);
  assert.equal(s.requests, 44229319);
  assert.equal(s.rate, (100 * 167518) / 44229319);
  assert.equal(summarize(rows.filter((r) => r.p95_ms === null)).peak, null);
  assert.equal(summarize([]).rate, null);
});
test("detects search degradation with adjacent complete windows", () => {
  const search = rows.filter((r) => r.service === "search");
  const result = trend(search, days);
  assert.equal(result.size, 7);
  assert.equal(result.delta.toFixed(2), "1.85");
  assert.equal(trend(search.slice(0, -1), days), null);
  assert.equal(trend(search, days.slice(0, 1)), null);
});

test("October 19 still expects eight readings and costs despite the missing gateway", () => {
  const date = "2026-10-19";
  const daily = rows.filter((r) => r.date === date);
  assert.equal(daily.length, 7);
  assert.equal(summarize(daily).priced, 7);
  assert.deepEqual(coverage(rows, [date], ""), { services: 8, expected: 8 });
  assert.equal(coverage(rows, [date], "web-gateway").expected, 1);
  assert.equal(coverage(rows, days, "").expected, 240);
});
