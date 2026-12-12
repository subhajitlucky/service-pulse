export function clean(input) {
  const seen = new Set(),
    keys = new Set(),
    rows = [],
    issues = [];
  for (const item of input) {
    const service = item.service.trim().toLowerCase();
    const row = { ...item, service };
    const key = [row.date, service, row.region].join("/");
    const signature = JSON.stringify(row);
    const flag = (message) => issues.push({ date: row.date, service, message });
    if (seen.has(signature)) {
      flag("Exact duplicate removed");
      continue;
    }
    seen.add(signature);
    if (keys.has(key)) {
      flag(
        "Conflicting service label. Later row set aside without reassignment.",
      );
      continue;
    }
    keys.add(key);
    if (row.cost_usd < 0) {
      flag("Negative cost excluded from spend");
      row.cost_usd = null;
    }
    if (row.p95_ms == null) flag("Missing p95 left blank");
    rows.push(row);
  }
  const days = [...new Set(rows.map((r) => r.date))].sort();
  for (const service of new Set(rows.map((r) => r.service))) {
    const recorded = new Set(
      rows.filter((r) => r.service === service).map((r) => r.date),
    );
    for (const date of days)
      if (!recorded.has(date))
        issues.push({
          service,
          date,
          message: "Missing day. No values inferred.",
        });
  }
  return { rows, issues, days };
}
// Count expected readings from the full roster, even on days a service is absent.
export function coverage(rows, days, service) {
  const services = service ? 1 : new Set(rows.map((r) => r.service)).size;
  return { services, expected: services * days.length };
}

export function summarize(rows) {
  let requests = 0,
    errors = 0,
    cents = 0,
    priced = 0,
    peak = null;
  for (const r of rows) {
    requests += r.requests;
    errors += r.errors;
    if (r.cost_usd != null) {
      priced++;
      cents += Math.round(100 * r.cost_usd);
    }
    if (r.p95_ms != null) peak = Math.max(peak ?? 0, r.p95_ms);
  }
  return {
    requests,
    errors,
    rate: requests ? (100 * errors) / requests : null,
    cost: priced ? cents / 100 : null,
    priced,
    peak,
  };
}
export function trend(rows, days) {
  const size = Math.min(7, Math.floor(days.length / 2));
  if (!size) return null;
  const slice = (dates) =>
    summarize(rows.filter((r) => dates.includes(r.date))).rate;
  const recent = slice(days.slice(-size)),
    prior = slice(days.slice(-2 * size, -size));
  if (
    prior == null ||
    recent == null ||
    new Set(
      rows
        .filter((r) => days.slice(-2 * size).includes(r.date))
        .map((r) => r.date),
    ).size !==
      2 * size
  )
    return null;
  return { recent, prior, size, delta: recent - prior };
}
