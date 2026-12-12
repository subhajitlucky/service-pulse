const columns = [
  ["name", "Service"],
  ["requests", "Requests"],
  ["errors", "Errors"],
  ["rate", "Error rate"],
  ["peak", "Peak p95"],
  ["cost", "Known spend"],
  ["count", "Coverage"],
];

const icons = {
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21",
  notifications: "M4 17h16l-2-4V9a6 6 0 0 0-12 0v4ZM10 20q2 3 4 0",
  "auth-api": "M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM9 11l2 2 4-4",
  "web-gateway":
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z",
  "payments-api":
    "M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M7 15h3",
  "media-resize": "M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6M4 4l6 6M20 20l-6-6",
  ledger: "M5 18V5q0-2 2-2h12v18H7a2 2 0 0 1 0-4h12M9 8h6M9 12h4",
  reports: "M4 3v17h17M9 15v-5M14 15V5M19 15v-3",
};

function icon(path) {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

// Independent vertical scales show each service’s trajectory. Break at missing days.
function sparkline(rows, days) {
  const rates = new Map(
    rows.filter((r) => r.requests).map((r) => [r.date, r.errors / r.requests]),
  );
  if (rates.size < 2) return "";
  const max = Math.max(...rates.values(), 0.0001);
  let path = "";
  for (const [i, day] of days.entries()) {
    if (!rates.has(day)) continue;
    const x = 1 + (74 * i) / (days.length - 1);
    const y = 21 - (18 * rates.get(day)) / max;
    path +=
      (rates.has(days[i - 1]) ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }
  return `<svg aria-hidden="true" class="svc-spark" viewBox="0 0 76 24" width="76" height="24"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

const number = (n) => n.toLocaleString("en-US");
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
function makeRow(g, rows, days, onInspect) {
  const tr = document.createElement("tr");
  const service = tr.insertCell();
  service.innerHTML = `<button type="button"><span class="svc-icon">${icon(Object.hasOwn(icons, g.name) ? icons[g.name] : icons.reports)}</span><span><strong></strong><small></small></span></button>`;
  service.querySelector("strong").textContent = g.name;
  service.querySelector("small").textContent = g.region;
  service
    .querySelector("button")
    .setAttribute("aria-label", "Inspect " + g.name);
  tr.onclick = () => onInspect(g.name);
  function cell(key, value, partial = false) {
    const td = tr.insertCell();
    td.dataset.label = columns[td.cellIndex][1];
    td.className = "svc-" + key;
    td.textContent = value + (partial ? " *" : "");
    return td;
  }
  cell("requests", number(g.requests));
  cell("errors", number(g.errors));
  const rate = cell("rate", g.rate == null ? "—" : g.rate.toFixed(2) + "%");
  rate.insertAdjacentHTML("afterbegin", sparkline(rows, days));
  if (g.change?.delta >= 0.5) rate.classList.add("svc-rising");
  cell(
    "peak",
    g.peak == null ? "—" : number(g.peak) + " ms",
    g.latencies < days.length,
  );
  cell(
    "cost",
    g.cost == null ? "—" : usd.format(g.cost),
    g.priced < days.length,
  );
  const coverage = cell("coverage", g.count + " / " + days.length);
  if (g.count < days.length) coverage.classList.add("svc-partial");
  coverage.insertAdjacentHTML("beforeend", icon("M9 6l6 6-6 6"));
  return tr;
}

const sorting = new WeakMap();
export function renderTable(container, groups, rows, days, onInspect) {
  const sort = sorting.get(container) ?? { key: "errors", direction: -1 };
  sorting.set(container, sort);
  container.classList.add("svc-grid");
  container.innerHTML = `<label class="svc-sort">Sort by <select></select></label>
    <div class="svc-scroll"><table aria-label="Service breakdown"><thead><tr></tr></thead><tbody></tbody></table></div>
    <p class="svc-foot">Peak p95 is the highest daily reading. Coverage counts days with traffic data. * Partial data.</p>`;
  const select = container.querySelector("select");
  const header = container.querySelector("thead tr");
  const body = container.querySelector("tbody");
  const entries = groups.map((g) => ({
    g,
    tr: makeRow(
      g,
      rows.filter((r) => r.service === g.name),
      days,
      onInspect,
    ),
  }));
  function applySort() {
    for (const th of header.children) {
      if (th.dataset.key === sort.key)
        th.setAttribute(
          "aria-sort",
          sort.direction === 1 ? "ascending" : "descending",
        );
      else th.removeAttribute("aria-sort");
    }
    select.value = sort.key + "/" + sort.direction;
    entries.sort(({ g: a }, { g: b }) => {
      const x = a[sort.key],
        y = b[sort.key];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      const order = typeof x === "string" ? x.localeCompare(y) : x - y;
      return order * sort.direction || a.name.localeCompare(b.name);
    });
    body.replaceChildren(...entries.map((e) => e.tr));
  }
  for (const [key, label] of columns) {
    const th = document.createElement("th");
    th.scope = "col";
    th.dataset.key = key;
    th.innerHTML = `<button type="button">${label}${icon("M12 4v16m-6-6 6 6 6-6")}</button>`;
    th.querySelector("button").onclick = () => {
      sort.direction =
        key === sort.key ? -sort.direction : key === "name" ? 1 : -1;
      sort.key = key;
      applySort();
    };
    header.append(th);
    select.add(new Option(label + " ↓", key + "/-1"));
    select.add(new Option(label + " ↑", key + "/1"));
  }
  select.onchange = () => {
    const [key, direction] = select.value.split("/");
    Object.assign(sort, { key, direction: Number(direction) });
    applySort();
  };
  applySort();
}
