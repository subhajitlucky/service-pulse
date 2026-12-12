import { coverage, summarize, trend } from "./metrics.js";
import { initFilters } from "./filters.js";
import { drawChart } from "./chart.js";
import { renderTable } from "./table.js";
const $ = (s) => document.querySelector(s);
const query = $("#query");
const num = (n) => n.toLocaleString("en-US");
const pct = (n) => (n == null ? "—" : n.toFixed(2) + "%");
const usd = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (d) => Number(d.slice(-2));
const metricNames = {
  rate: "Error rate",
  requests: "Requests",
  cost: "Spend",
  peak: "P95 latency",
};
const icons = {
  requests: "M3 12h4l4-9 4 18 3-9h3",
  rate: "M12 8v5m0 3v.2M10 4 2.5 18a1.7 1.7 0 0 0 1.5 2.5h16a1.7 1.7 0 0 0 1.5-2.5L14 4a2.2 2.2 0 0 0-4 0Z",
  cost: "M20 7H5a2 2 0 0 1 0-4h13v4M3 5v13a2 2 0 0 0 2 2h15V7m0 4h-4a2.5 2.5 0 0 0 0 5h4",
  arrow: "M4 12h16m-6-6 6 6-6 6",
};
const icon = (key) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]}"/></svg>`;
let data,
  filters,
  scope,
  series = [],
  metric = "rate";
function spark(key) {
  const values = series.map((d) => d[key]),
    valid = values.filter((n) => n != null);
  if (valid.length < 2) return "";
  const min = Math.min(...valid),
    span = Math.max(...valid) - min;
  const x = (i) => 2 + (i * 124) / (values.length - 1);
  const y = (v) => (span ? 43 - (37 * (v - min)) / span : 25);
  let line = "",
    area = "",
    start;
  values.forEach((v, i) => {
    if (v == null) return;
    if (values[i - 1] == null) {
      start = x(i);
      line += "M" + start + " " + y(v);
    } else line += " L" + x(i) + " " + y(v);
    if (values[i + 1] == null)
      area += line.slice(line.lastIndexOf("M")) + " V51 H" + start + " Z";
  });
  return `<svg class="spark" viewBox="0 0 128 52" aria-hidden="true"><defs><linearGradient id="g${key}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".21"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#g${key})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function draw() {
  if (!series.length || $("#report").hidden) return;
  $("#chartTitle").textContent =
    metric === "peak" ? "Peak daily p95" : metricNames[metric] + " trend";
  document
    .querySelectorAll("[data-metric]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.metric === metric)),
    );
  drawChart($("#chart"), series, metric);
}
function inspect(name) {
  metric = "rate";
  query.value = "";
  filters.setService(name);
  $("#plot").scrollIntoView({ block: "center" });
  $("#plot").focus({ preventScroll: true });
}
// A contour detail for the insight panel, separate from the data chart.
const mesh =
  '<svg class="mesh" viewBox="0 0 230 125" aria-hidden="true" fill="none" stroke="currentColor" stroke-width=".85">' +
  Array.from(
    { length: 27 },
    (_, i) =>
      `<path opacity="${0.56 - i * 0.018}" d="M${i * 3} -10 C 120 10 102 ${114 - i * 3} 170 ${51 - i * 1.8} S 216 ${40 + i * 4} 246 ${29 + i * 4}"/>`,
  ).join("") +
  "</svg>";
function insight(groups, days) {
  const signal = $("#signal");
  const top = groups
    .filter((g) => g.change)
    .sort((a, b) => b.change.delta - a.change.delta)[0];
  const rising = top?.change.delta >= 0.5;
  signal.classList.toggle("rising", !!rising);
  const service = top || groups[0],
    change = service.change;
  const subtitle = !top
    ? "Limited history"
    : rising
      ? "Needs attention"
      : "Within threshold";
  const title = !top
    ? "Comparison unavailable"
    : rising
      ? "Rising error rate"
      : "No spike detected";
  const name = service.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  let detail = "Choose two or more complete days to compare error rates.";
  let comparison = "";
  if (change) {
    const { prior, recent, size, delta } = change;
    const period = (start, end) =>
      "Oct " +
      day(days.at(start)) +
      (size === 1 ? "" : "–" + day(days.at(end)));
    comparison = `<div class="compare"><div><small>${period(-2 * size, -size - 1)}</small><b>${pct(prior)}</b></div>${icon("arrow")}<div><small>${period(-size, -1)}</small><b>${pct(recent)}</b></div></div>`;
    detail = `The error rate for <strong>${name}</strong> ${delta > 0 ? "rose by" : delta < 0 ? "fell by" : "held steady at"} ${delta === 0 ? pct(recent) : Math.abs(delta).toFixed(2) + " percentage points"} in the last ${size === 1 ? "day" : size + " days"}.`;
  }
  signal.innerHTML = `${mesh}<div class="beacon"><i></i>${subtitle}</div><h2>${title}</h2><p>${detail}</p>${comparison}<button>${scope.service ? "View all services" : "Inspect " + name} ${icon("arrow")}</button>`;
  signal.querySelector("button").onclick = () =>
    inspect(scope.service ? "" : name);
}
function render() {
  const { start, end, service } = scope;
  const days = data.days.filter((d) => d >= start && d <= end);
  const rows = data.rows.filter(
    (r) => days.includes(r.date) && (!service || r.service === service),
  );
  const names = [...new Set(rows.map((r) => r.service))];
  const { services, expected } = coverage(data.rows, days, service);
  const total = summarize(rows);
  $("#reset").hidden =
    !service && days.length === data.days.length && !query.value;
  $("#period").textContent =
    `${service || services + " services"} · ${days.length} day${days.length === 1 ? "" : "s"} · ${num(rows.length)} of ${expected} daily readings`;
  $("#error").textContent = rows.length
    ? ""
    : "No readings in this range. Try another date or reset the filters.";
  $("#report").hidden = !rows.length;
  $("#export").disabled = !rows.length;
  $("#export").onclick = () => download(rows);
  series = days.map((day) => {
    const daily = rows.filter((r) => r.date === day);
    const stats = summarize(daily);
    if (!daily.length) stats.requests = null;
    return { day, ...stats };
  });
  const cards = [
    [
      "requests",
      "Total requests",
      num(total.requests),
      num(Math.round(total.requests / new Set(rows.map((r) => r.date)).size)) +
        " per recorded day",
    ],
    [
      "rate",
      "Error rate",
      pct(total.rate),
      num(total.errors) + " failed requests",
    ],
    [
      "cost",
      "Known spend",
      usd(total.cost),
      total.priced + " of " + expected + " costs recorded",
    ],
  ];
  if (rows.length) {
    $("#metrics").innerHTML = cards
      .map(
        ([key, title, value, detail]) =>
          `<button class="stat ${key}" data-metric="${key}"><span>${icon(key)}${title}</span><b>${value}</b><small>${detail}</small>${spark(key)}</button>`,
      )
      .join("");
    draw();
  }
  const groups = names
    .map((name) => {
      const group = rows.filter((r) => r.service === name);
      return {
        name,
        region: group[0].region,
        count: group.length,
        latencies: group.filter((r) => r.p95_ms != null).length,
        ...summarize(group),
        change: trend(group, days),
      };
    })
    .sort((a, b) => b.errors - a.errors);
  if (groups.length) insight(groups, days);
  function search() {
    const q = query.value.trim().toLowerCase();
    const matches = groups.filter(
      (g) => g.name.includes(q) || g.region.includes(q),
    );
    $("#count").textContent = matches.length;
    if (matches.length) renderTable($("#grid"), matches, rows, days, inspect);
    else $("#grid").textContent = "No matching services.";
    $("#reset").hidden = !service && days.length === data.days.length && !q;
  }
  query.oninput = search;
  search();
}
function download(rows) {
  const keys = [
    "date",
    "service",
    "region",
    "requests",
    "errors",
    "p95_ms",
    "cost_usd",
  ];
  const csv = [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => r[k]).join(",")),
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download =
    "pulse-" +
    (scope.service || "all") +
    "-" +
    scope.start +
    "-" +
    scope.end +
    ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
try {
  const response = await fetch("/api/usage");
  if (!response.ok) throw Error("Usage API unavailable");
  data = await response.json();
  scope = { service: "", start: data.days[0], end: data.days.at(-1) };
  filters = initFilters(
    $("#filters"),
    [...new Set(data.rows.map((r) => r.service))].sort(),
    data.days,
    (next) => {
      scope = next;
      query.value = "";
      render();
    },
  );
  for (const issue of data.issues) {
    const li = document.createElement("li"),
      b = document.createElement("b");
    b.textContent = "Oct " + day(issue.date) + " · " + issue.service;
    li.append(b, issue.message);
    $("#notes ul").append(li);
  }
  $("#noteCount").textContent = data.issues.length;
  $("#quality").disabled = false;
  $("#quality").onclick = () => $("#notes").showModal();
  $("#reset").onclick = () => {
    metric = "rate";
    filters.reset();
  };
  $("#switch").innerHTML = Object.entries(metricNames)
    .map(([k, v]) => `<button data-metric="${k}">${v}</button>`)
    .join("");
  $("#report").onclick = (e) => {
    const btn = e.target.closest("[data-metric]");
    if (btn) {
      metric = btn.dataset.metric;
      draw();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "/" &&
      !e.ctrlKey &&
      !e.metaKey &&
      e.target !== query &&
      !document.querySelector("dialog[open],:popover-open")
    ) {
      e.preventDefault();
      query.focus();
    }
  });
  const nav = () =>
    document
      .querySelectorAll(".mast nav a")
      .forEach((a) =>
        a.classList.toggle("active", a.hash === (location.hash || "#overview")),
      );
  window.addEventListener("hashchange", nav);
  nav();
  render();
  new ResizeObserver(draw).observe($("#chart"));
} catch (err) {
  $("#period").textContent = "Unable to load usage. Reload to retry.";
  console.error(err);
}
