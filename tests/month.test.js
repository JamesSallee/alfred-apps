// The month in figures (js/month-core.js) and the goal pace (js/body-core.js). Made-up figures only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { monthSummary, daysOf, prevMonth } from "../js/month-core.js";
import { trendSeries, goalPace } from "../js/body-core.js";
import { addDays } from "../js/dates.js";

test("month days and the month before", () => {
  assert.equal(daysOf("2026-02").length, 28);
  assert.equal(daysOf("2028-02").length, 29);
  assert.equal(prevMonth("2026-01"), "2025-12");
});

test("a month's summary averages only the days that have each figure", () => {
  const rows = {
    settings: { food: { targets: [{ since: "2026-01-01", kcal: 2000 }] } },
    "food/2026-03-02": { entries: [{ kcal: 1900, protein: 140 }] },
    "food/2026-03-03": { entries: [{ kcal: 2500, protein: 100 }] },
    "body/2026-03-02": { kcalOut: 2400, steps: 8000, restingHr: 55, sleep: { asleepMin: 420 } },
    "body/2026-03-03": { kcalOut: 2600, steps: 10000, restingHr: 57 },
  };
  const weights = [{ date: "2026-03-01", kg: 90 }, { date: "2026-03-15", kg: 89, muscleKg: 40 }, { date: "2026-03-30", kg: 88.5, muscleKg: 40.2 }];
  const s = monthSummary({ month: "2026-03", get: (k) => rows[k], weights,
    workouts: [{ start: "2026-03-04T12:00:00Z", kind: "strength" }, { start: "2026-03-05T12:00:00Z", kind: "walk" }, { start: "2026-04-01T12:00:00Z", kind: "yoga" }] });
  assert.deepEqual(s.food, { days: 2, kcal: 2200, protein: 120, nearTarget: { near: 1, of: 2 } });
  assert.deepEqual(s.sleep, { nights: 1, asleepMin: 420 });
  assert.deepEqual(s.out, { days: 2, kcal: 2500, steps: 9000, restingHr: 56 });
  assert.equal(s.weight.weighIns, 3);
  assert.equal(s.weight.startKg, 90);
  assert.ok(s.weight.endKg < 90);
  assert.equal(s.weight.muscleChangeKg, 0.2);
  assert.deepEqual(s.workouts, { strength: 1, cardio: 0, yoga: 0, walk: 1, other: 0 });
  assert.equal(monthSummary({ month: "2026-05", get: () => undefined, weights: [] }), null);
});

test("goal pace: a date when heading there, plain words when not", () => {
  const rows = []; for (let i = 0; i < 40; i++) rows.push({ date: addDays("2026-01-01", i), kg: 90 - i * 0.05 });
  const series = trendSeries(rows);
  const p = goalPace({ series, goalKg: 85, today: "2026-02-09", addDays });
  assert.equal(p.status, "on-pace");
  assert.ok(p.date > "2026-02-09");
  assert.ok(p.lbPerWeek < 0);
  assert.equal(goalPace({ series, goalKg: 95, today: "2026-02-09", addDays }).status, "not-toward");
  assert.equal(goalPace({ series, goalKg: 50, today: "2026-02-09", addDays }).status, "far");
  assert.equal(goalPace({ series, goalKg: null, today: "2026-02-09", addDays }), null);
});
