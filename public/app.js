import { summarize, trend } from "./metrics.js";
const $ = (s) => document.querySelector(s);
const service = $("#service"),
  start = $("#start"),
  end = $("#end"),
  query = $("#query"),
  measure = $("#measure");
const number = (n) => n.toLocaleString("en-US");
const percent = (n) => (n == null ? "—" : n.toFixed(2) + "%");
const money = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const date = (d) => "Oct " + Number(d.slice(-2));
let data,
  series = [];
function draw() {
  const chart = $("#chart"),
    width = chart.clientWidth;
  if (!width || !series.length) return;
  const key = measure.value,
    values = series.map((x) => x[key]);
  const format = {
    rate: percent,
    requests: number,
    cost: money,
    peak: (n) => n + " ms",
  }[key];
  if (values.every((v) => v == null)) {
    chart.textContent = "No readings for this metric.";
    return;
  }
  const max = Math.max(0.01, ...values) * 1.08;
  const left = key === "requests" ? 83 : 68;
  const x = (i) =>
    series.length === 1
      ? width / 2
      : left + (i * (width - left - 24)) / (series.length - 1);
  const y = (v) => 182 - (157 * v) / max;
  const color = key === "rate" ? "#d25930" : "#087e80";
  let svg =
    '<svg height="220" role="img" aria-label="Daily ' +
    measure.selectedOptions[0].text +
    '"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="' +
    color +
    '" stop-opacity=".19"/><stop offset="1" stop-color="' +
    color +
    '" stop-opacity=".01"/></linearGradient></defs>';
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    svg +=
      '<path stroke="#dae3ed" stroke-dasharray="4 3" d="M' +
      left +
      " " +
      y(v) +
      "H" +
      (width - 24) +
      '"/><text text-anchor="end" x="' +
      (left - 9) +
      '" y="' +
      (y(v) + 4) +
      '">' +
      format(key === "rate" ? v : Math.round(v)) +
      "</text>";
  }
  let line = "",
    first;
  values.forEach((v, i) => {
    if (v == null) return;
    if (!line) first = i;
    line += (line ? " L" : "M") + x(i) + " " + y(v);
    if (values[i + 1] == null) {
      svg +=
        '<path fill="url(#fade)" d="' +
        line +
        " L" +
        x(i) +
        " 182 H" +
        x(first) +
        ' Z"/><path fill="none" stroke="' +
        color +
        '" stroke-width="2.6" stroke-linejoin="round" d="' +
        line +
        '"/>';
      line = "";
    }
  });
  const step = Math.max(
    1,
    Math.ceil((65 * (series.length - 1)) / (width - left - 24)),
  );
  values.forEach((v, i) => {
    const day = date(series[i].day);
    if (i % step === 0)
      svg +=
        '<text text-anchor="middle" x="' +
        x(i) +
        '" y="206">' +
        day +
        "</text>";
    if (v != null)
      svg +=
        '<circle cx="' +
        x(i) +
        '" cy="' +
        y(v) +
        '" r="3.4" fill="' +
        color +
        '" stroke="white"><title>' +
        day +
        " · " +
        format(v) +
        "</title></circle>";
  });
  chart.innerHTML = svg + "</svg>";
}
function render() {
  const days = data.days.filter((d) => d >= start.value && d <= end.value);
  const rows = data.rows.filter(
    (r) =>
      days.includes(r.date) &&
      (!service.value || r.service === service.value) &&
      [r.service, r.region].some((s) =>
        s.includes(query.value.trim().toLowerCase()),
      ),
  );
  const names = [...new Set(rows.map((r) => r.service))];
  const total = summarize(rows);
  $("#report").hidden = !rows.length;
  $("#error").textContent = !days.length
    ? "Select a valid date range within October 1–30."
    : !rows.length
      ? "No matching readings. Change the filters or use Reset."
      : "";
  $("#period").textContent =
    names.length +
    " service" +
    (names.length === 1 ? "" : "s") +
    " · " +
    days.length +
    " days · October 2026";
  if (!rows.length) return;
  const partial = rows.length < days.length * names.length;
  const cards = [
    [
      "Requests",
      number(total.requests),
      rows.length + " service-days" + (partial ? " · incomplete" : ""),
    ],
    ["Error rate", percent(total.rate), number(total.errors) + " errors"],
    [
      "Known spend",
      money(total.cost),
      total.priced + " of " + days.length * names.length + " costs recorded",
    ],
  ];
  $("#metrics").innerHTML = cards
    .map(
      ([label, value, detail]) =>
        "<article><p>" +
        label +
        "</p><strong>" +
        value +
        "</strong><small>" +
        detail +
        "</small></article>",
    )
    .join("");
  series = days.map((day) => {
    const daily = rows.filter((r) => r.date === day);
    const stats = summarize(daily);
    if (!daily.length) stats.requests = null;
    return { day, ...stats };
  });
  draw();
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
  const worst = groups
    .filter((g) => g.change?.delta >= 0.5)
    .sort((a, b) => b.change.delta - a.change.delta)[0];
  const signal = $("#signal");
  signal.classList.toggle("alert", !!worst);
  signal.replaceChildren();
  if (worst) {
    const { size, recent, prior } = worst.change;
    const label = document.createElement("strong");
    label.textContent = worst.name + " needs attention";
    signal.append(
      label,
      "Error rate rose from " +
        percent(prior) +
        " to " +
        percent(recent) +
        " over the last two " +
        size +
        "-day periods.",
    );
    if (!service.value)
      signal.append(focusButton(worst.name, "Inspect service →"));
  } else
    signal.textContent = groups.some((g) => g.change)
      ? "No rise of 0.5 percentage points or more among comparable services."
      : "More complete days are needed to compare error rates.";
  $("tbody").replaceChildren(
    ...groups.map((g) => {
      const tr = document.createElement("tr"),
        name = tr.insertCell(),
        region = document.createElement("small");
      region.textContent = g.region;
      name.append(focusButton(g.name, g.name), region);
      for (const v of [
        number(g.requests),
        number(g.errors),
        percent(g.rate),
        g.peak == null
          ? "—"
          : number(g.peak) + " ms" + (g.latencies < days.length ? " *" : ""),
        money(g.cost) + (g.priced < days.length ? " *" : ""),
        g.count + " / " + days.length,
      ])
        tr.insertCell().textContent = v;
      if (g === worst) tr.cells[3].className = "warn";
      return tr;
    }),
  );
}
function focusButton(name, label) {
  const button = document.createElement("button");
  button.textContent = label;
  button.onclick = () => {
    service.value = name;
    query.value = "";
    measure.value = "rate";
    render();
    $("#plot").scrollIntoView({ block: "nearest" });
    measure.focus({ preventScroll: true });
  };
  return button;
}
function reset() {
  service.value = query.value = "";
  start.value = data.days[0];
  end.value = data.days.at(-1);
  measure.value = "rate";
  render();
}
try {
  const response = await fetch("/api/usage");
  if (!response.ok) throw Error("Usage API unavailable");
  data = await response.json();
  for (const name of [...new Set(data.rows.map((r) => r.service))].sort())
    service.add(new Option(name, name));
  for (const el of [start, end]) {
    el.min = data.days[0];
    el.max = data.days.at(-1);
  }
  for (const issue of data.issues) {
    const li = document.createElement("li");
    li.textContent =
      date(issue.date) + " · " + issue.service + " — " + issue.message;
    $("ul").append(li);
  }
  $("#quality").textContent = "Data notes (" + data.issues.length + ")";
  $("#quality").onclick = () => $("dialog").showModal();
  for (const el of [start, end, service, query, measure]) el.oninput = render;
  $("#reset").onclick = reset;
  new ResizeObserver(draw).observe($("#chart"));
  reset();
} catch (err) {
  $("#period").textContent = "Unable to load usage. Reload to retry.";
  console.error(err);
}
