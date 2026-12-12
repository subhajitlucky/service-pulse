# Service Pulse

Run `npm start` with Node.js 20+ and open http://127.0.0.1:4173. No dependency installation, accounts or API keys are required. Run `npm test` for the data checks.

## Morning review

Start with **search**. Its request-weighted error rate rose from 0.84% on October 17–23 to 2.70% on October 24–30. The last week alone had 42,156 errors. Select **Inspect search**, switch the chart to **P95 latency**, and check changes around October 21 against deployment and dependency logs. The data shows a correlation, without establishing a cause.

## How it works

The Node server reads the supplied service-usage.json once at startup. GET /api/usage returns normalized rows, dates and quality notes. Browser-side filtering keeps the small snapshot responsive. Service and inclusive date filters control the dashboard and CSV export. Press / to search the table by service or region. This narrows the table only. Click any metric card to change the chart, then use the arrow keys on its slider to inspect individual days. The table ranks services by absolute failed requests to prioritize customer impact.

- Sum errors and divide by summed requests so small services don't dominate the rate. Peak p95 is the maximum available daily p95, since a true combined percentile requires latency distributions.
- Compare the latest two adjacent complete periods of up to seven days each. Flag the largest increase of at least 0.5 percentage points. This is a triage heuristic. With short ranges, an odd leading day is unused for the comparison.
- Keep the first observation per date, normalized service and region. Drop the exact October 12 duplicate. The October 19 mixed-case Payments-API row conflicts with the existing payments-api observation. Its volume resembles the missing web-gateway reading, but the source cannot confirm its identity. Set it aside and surface both issues. No interpolation.
- Keep traffic when p95 is missing. Exclude the negative search cost pending confirmation of a credit. Sum known costs in cents. Missing records can depress daily totals, especially October 19. The 241 input records yield 239 observations and 238 usable costs.
- The chart and table assume this October 2026 snapshot with one region per service. Data notes always cover the full file.

## Verification and next step

Try the search drill-down, set October 24–30, then Reset and search for eu-west. Check that only reports remains. Tests cover duplicates, ambiguous labels, incomplete measurements, weighted rates and trend windows.

With more time, add a source reconciliation view so an operator can resolve the October 19 conflict using the original event ID and see the impact on totals.

Codex implemented the dashboard and data tests. Parallel agents worked on chart rendering, filter controls and the service table. Integration checks included desktop and phone layouts and a comparison of the seven-day Search CSV with the source JSON.

Geist is bundled under the SIL Open Font License in OFL.txt.
