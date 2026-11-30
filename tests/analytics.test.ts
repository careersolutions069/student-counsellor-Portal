import test from "node:test";
import assert from "node:assert/strict";
import { analyticsPeriod, change, formatPeriod, indiaToday, percent } from "../lib/analytics";

test("periods use India dates, including just after India midnight", () => {
  // 18:31 UTC on 30 Nov is 00:01 IST on 1 Dec.
  const justAfterMidnight = new Date("2026-11-30T18:31:00Z");
  assert.equal(indiaToday(justAfterMidnight), "2026-12-01");
  assert.deepEqual(analyticsPeriod({ range: "today" }, justAfterMidnight), { range: "today", from: "2026-12-01", to: "2026-12-01", today: "2026-12-01" });
  assert.deepEqual(analyticsPeriod({}, justAfterMidnight), { range: "7", from: "2026-11-25", to: "2026-12-01", today: "2026-12-01" });
  assert.equal(analyticsPeriod({ range: "30" }, justAfterMidnight).from, "2026-11-02");
});

test("custom dates are validated", () => {
  const now = new Date("2026-11-30T06:00:00Z");
  assert.deepEqual(analyticsPeriod({ range: "custom", from: "2026-11-01", to: "2026-11-15" }, now), { range: "custom", from: "2026-11-01", to: "2026-11-15", today: "2026-11-30" });
  for (const bad of [{ from: "2026-11-15", to: "2026-11-01" }, { from: "2025-01-01", to: "2026-11-30" }, { from: "2026-11-01", to: "2026-12-05" }, { from: "nope", to: "2026-11-02" }]) {
    const period = analyticsPeriod({ range: "custom", ...bad }, now);
    assert.equal(period.range, "7");
    assert.equal("invalid" in period, true);
  }
});

test("percentages show a dash without a denominator", () => {
  assert.equal(percent(0, 0), "—");
  assert.equal(percent(3, 0), "—");
  assert.equal(percent(1, 3), "33%");
  assert.equal(change(5, 5), "Same as the previous period");
  assert.equal(change(8, 5), "+3 vs previous period (5)");
  assert.equal(change(2, 5), "−3 vs previous period (5)");
  assert.equal(formatPeriod("2026-11-24", "2026-11-30"), "24 Nov – 30 Nov 2026");
});
