const metrics = {
  rate: {
    title: "Error rate",
    color: "#f15b36",
    format: (n) => n.toFixed(2) + "%",
  },
  requests: {
    title: "Requests",
    color: "#5264db",
    format: (n) => Math.round(n).toLocaleString("en-US"),
  },
  cost: {
    title: "Known spend",
    color: "#079673",
    format: (n) =>
      "$" +
      n.toLocaleString("en-US", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      }),
  },
  peak: {
    title: "Highest daily p95",
    color: "#8657d2",
    format: (n) => Math.round(n).toLocaleString("en-US") + " ms",
  },
};
const dayLabel = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

function tickLabel(n, key) {
  if (key === "rate") return +n.toFixed(3) + "%";
  if (key === "peak") return n + " ms";
  return (key === "cost" ? "$" : "") + compact.format(n);
}

// Pick a readable interval with a little air above the highest data point.
function tickSize(max) {
  const target = ((max || 1) * 1.04) / 4;
  const unit = 10 ** Math.floor(Math.log10(target));
  return (
    [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].find(
      (n) => n * unit >= target,
    ) * unit
  );
}

// Horizontal tangents at extrema keep the curve inside the observed range.
// Missing days break a path instead of implying an interpolated reading.
function traces(points, bottom, color, fill) {
  let paths = "",
    d = "",
    start;
  points.forEach((point, i) => {
    if (!point) return;
    const { x, y } = point;
    const prev = points[i - 1],
      next = points[i + 1];
    if (!prev) {
      start = x;
      d = `M${x} ${y}`;
    } else {
      const dx = (x - prev.x) / 3;
      d += `C${prev.x + dx} ${prev.y + prev.slope / 3} ${x - dx} ${y - point.slope / 3} ${x} ${y}`;
    }
    if (!next) {
      paths += `<path d="${d} V${bottom} H${start} Z" fill="url(#${fill})"/>
        <path d="${d}" stroke="${color}" stroke-linecap="round" stroke-width="2.7" fill="none"/>
        <circle cx="${x}" cy="${y}" r="8" fill="${color}" opacity=".15"/>
        <circle cx="${x}" cy="${y}" r="4.5" fill="${color}" stroke="white" stroke-width="2"/>`;
    }
  });
  return paths;
}

export function drawChart(container, series, key) {
  container.classList.add("pulse-chart");
  const width = container.clientWidth,
    height = container.clientHeight;
  if (!width || !height) return;
  const { title, color, format } = metrics[key];
  const values = series.map((day) => day[key]);
  const valid = values.filter(Number.isFinite);
  if (!valid.length) {
    container.onpointerdown = container.onpointermove = null;
    container.onpointerleave = container.onpointercancel = null;
    container.textContent = "No readings for this metric.";
    return;
  }

  const step = tickSize(Math.max(...valid));
  const top = 14,
    bottom = height - 32;
  const ticks = Array.from({ length: 5 }, (_, i) => tickLabel(i * step, key));
  const left = 14 + 6.6 * Math.max(...ticks.map((t) => t.length)),
    right = width - 22;
  const last = series.length - 1;
  const x = (i) => left + (right - left) * (last ? i / last : 0.5);
  const y = (n) => bottom - (n / (4 * step)) * (bottom - top);
  const dates = series.map((item) => dayLabel.format(new Date(item.day)));
  const points = values.map((v, i) => {
    if (!Number.isFinite(v)) return null;
    const before = y(v) - y(values[i - 1] ?? v),
      after = y(values[i + 1] ?? v) - y(v);
    const slope =
      before * after > 0 ? (2 * before * after) / (before + after) : 0;
    return { x: x(i), y: y(v), slope };
  });

  const range = Math.min(last, Math.max(1, Math.floor((right - left) / 68)));
  const fill = (container.id || "pulse") + "-area";
  let svg = `<defs><linearGradient id="${fill}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${bottom}">
    <stop stop-color="${color}" stop-opacity=".29"/>
    <stop offset="1" stop-color="${color}" stop-opacity=".02"/>
  </linearGradient></defs>`;
  ticks.forEach((label, i) => {
    const cy = y(i * step);
    svg += `<path d="M${left} ${cy} H${right}" stroke="#d9dde5" stroke-dasharray="2 4"/>
      <text x="${left - 11}" y="${cy + 4}" text-anchor="end">${label}</text>`;
  });
  for (let index = 0; index <= range; index++) {
    const i = range ? Math.round((index * last) / range) : 0;
    svg += `<text x="${x(i)}" y="${height - 6}" text-anchor="middle">${dates[i]}</text>`;
  }

  svg += traces(points, bottom, color, fill);
  if (valid.length > 1) {
    const volume = series.reduce((sum, d) => sum + (d.requests ?? 0), 0);
    const avg =
      key === "rate" && volume
        ? series.reduce(
            (sum, d) => sum + (d.rate ?? 0) * (d.requests ?? 0),
            0,
          ) / volume
        : valid.reduce((a, b) => a + b) / valid.length;
    const cy = y(avg);
    // Keep the label on the emptier side of the plotted line.
    const near = points.filter((p) => p && p.x < left + 95);
    const above = near.filter((p) => p.y <= cy).length;
    const below =
      cy < top + 16 || (cy < bottom - 20 && above > near.length / 2);
    const labelY = below ? cy + 16 : cy - 7;
    svg += `<path d="M${left} ${cy} H${right}" stroke="#8b919d" stroke-dasharray="5 5"/>
      <text class="avg" x="${left + 4}" y="${labelY}">Avg ${format(avg)}</text>`;
  }

  const focused = container.contains(document.activeElement);
  container.innerHTML = `<svg aria-hidden="true" width="${width}" height="${height}">${svg}
    <g class="cursor" visibility="hidden">
      <path d="M0 ${top} V${bottom}" stroke="#56606e" stroke-dasharray="3 3"/>
      <circle r="5" fill="${color}" stroke="white" stroke-width="2"/>
    </g></svg>
    <output aria-hidden="true"><span></span><strong></strong></output>
    <input aria-label="${title} by day" type="range" min="0" max="${last}" value="${last}"/>`;
  const cursor = container.querySelector(".cursor"),
    marker = cursor.querySelector("circle");
  const hint = container.querySelector("output"),
    input = container.querySelector("input");
  function select(i) {
    const point = points[i];
    const label = point ? format(values[i]) : "No reading";
    input.value = i;
    input.setAttribute("aria-valuetext", dates[i] + ", " + label);
    cursor.setAttribute("transform", `translate(${x(i)} 0)`);
    cursor.setAttribute("visibility", "visible");
    marker.setAttribute("cy", point?.y ?? 0);
    marker.setAttribute("opacity", point ? 1 : 0);
    hint.firstElementChild.textContent = dates[i];
    hint.lastElementChild.textContent = label;
    hint.style.left =
      Math.max(
        0,
        Math.min(width - 122, x(i) + (x(i) + 134 > width ? -134 : 12)),
      ) + "px";
    hint.style.top =
      Math.max(0, Math.min(height - 70, (point?.y ?? height / 2) - 30)) + "px";
    hint.hidden = false;
  }
  function clear() {
    cursor.setAttribute("visibility", "hidden");
    hint.hidden = true;
  }
  function inspect(e) {
    const px = e.clientX - container.getBoundingClientRect().left;
    const i = Math.round((last * (px - left)) / (right - left));
    select(Math.max(0, Math.min(last, i)));
  }
  container.onpointermove = inspect;
  container.onpointerdown = (e) => {
    if (e.pointerType === "touch") input.focus({ preventScroll: true });
    inspect(e);
  };
  container.onpointerleave = (e) => {
    if (e.pointerType !== "touch") clear();
  };
  container.onpointercancel = clear;
  input.oninput = input.onfocus = () => select(Number(input.value));
  input.onblur = clear;
  input.onkeydown = (e) => {
    if (e.key === "Escape") clear();
  };
  select(last);
  if (focused) input.focus({ preventScroll: true });
  else clear();
}
