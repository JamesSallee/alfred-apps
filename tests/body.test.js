import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";

const B = await import("../js/body-core.js");
const { addDays } = await import("../js/dates.js");

// Made-up figures throughout.
test("the trend smooths one heavy morning and follows a steady change", () => {
  const rows = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"].map((date) => ({ date, kg: 80 }));
  rows.push({ date: "2026-11-05", kg: 82 }); // a salty dinner
  const s = B.trendSeries(rows);
  assert.equal(s[0].trend, 80);
  assert.ok(s.at(-1).trend < 80.3, "one heavy day barely moves it");
  // Unsorted input and gaps: a week's gap counts as a week of smoothing.
  const gap = B.trendSeries([{ date: "2026-11-08", kg: 79 }, { date: "2026-11-01", kg: 80 }]);
  assert.equal(gap[0].date, "2026-11-01");
  assert.ok(gap[1].trend < 79.6 && gap[1].trend > 79.4);
});

test("trendOn uses the latest weigh-in on or before the day", () => {
  const s = B.trendSeries([{ date: "2026-11-01", kg: 80 }, { date: "2026-11-10", kg: 79 }]);
  assert.equal(B.trendOn(s, "2026-10-31"), null);
  assert.equal(B.trendOn(s, "2026-11-05"), 80);
  assert.equal(B.trendOn(s, "2026-11-12"), s[1].trend);
});

test("change words are neutral", () => {
  const rows = []; for (let i = 0; i < 30; i++) rows.push({ date: addDays("2026-11-01", i), kg: 85 - i * 0.05 });
  const s = B.trendSeries(rows);
  assert.match(B.changeWords(s, "2026-11-30", 14, addDays), /^down [\d.]+ lb in 14 days$/);
  const flat = B.trendSeries(rows.map((r) => ({ ...r, kg: 85 })));
  assert.equal(B.changeWords(flat, "2026-11-30", 14, addDays), "level over 14 days");
});

test("real burn: intake less the trend's change, unlogged days left out", () => {
  // Weight steady at 80 kg for a month, eating 2,400 on logged days: the burn is about 2,400.
  const rows = []; for (let i = 0; i < 40; i++) rows.push({ date: addDays("2026-11-01", i), kg: 80 });
  const s = B.trendSeries(rows);
  const today = "2026-12-05";
  const kcalOn = (d) => (d.endsWith("3") ? null : 2400); // some days unlogged
  const r = B.realBurn({ series: s, kcalOn, today, addDays });
  assert.equal(r.burn, 2400);
  assert.ok(r.logged < 21 && r.logged >= 10);
  // Losing weight while eating 2,000: the burn is above 2,000.
  const lose = B.trendSeries(rows.map((x, i) => ({ ...x, kg: 82 - i * 0.07 })));
  assert.ok(B.realBurn({ series: lose, kcalOn: () => 2000, today, addDays }).burn > 2000);
  // Too few logged days: no figure yet, but it says how many.
  const few = B.realBurn({ series: s, kcalOn: (d) => (d >= "2026-12-01" ? 2000 : null), today, addDays });
  assert.equal(few.burn, null);
  assert.equal(few.logged, 4);
  // No weigh-ins at the start of the window: nothing.
  assert.equal(B.realBurn({ series: B.trendSeries([{ date: "2026-12-04", kg: 80 }]), kcalOn: () => 2000, today, addDays }), null);
});

test("the Wardrobe nudge waits for the trend to move past the threshold", async () => {
  const { trendSeries, remeasureNudge, trendLbOn } = await import("../js/body-core.js");
  const rows = []; for (let i = 0; i < 60; i++) { const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10); rows.push({ date: d, kg: 90 - i * 0.05 }); }
  const s = trendSeries(rows);
  const moved = remeasureNudge({ series: s, lastMeasured: "2026-01-10", today: "2026-03-01" });
  assert.ok(moved < -4, "down more than 4 lb");
  assert.equal(remeasureNudge({ series: s, lastMeasured: "2026-02-25", today: "2026-03-01" }), null);
  assert.equal(remeasureNudge({ series: s, lastMeasured: null, today: "2026-03-01" }), null);
  assert.equal(trendLbOn(s, "2025-12-01"), null);
});
