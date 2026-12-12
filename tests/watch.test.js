// The watch's data points -> body/<date> rows (supabase/functions/google-health/shape.js). Made-up figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addDay, mainSleeps, matchPeloton, numberIn, shapeOf, toWorkout } from "../supabase/functions/google-health/shape.js";

const night = (start, end, asleep, main) => ({ sleep: {
  interval: { startTime: start, endTime: end },
  metadata: main == null ? {} : { mainSleep: main },
  summary: { minutesAsleep: String(asleep), minutesAwake: "30", minutesInSleepPeriod: String(asleep + 30),
    stagesSummary: [{ type: "AWAKE", minutes: "30" }, { type: "LIGHT", minutes: "200" }, { type: "DEEP", minutes: "60" }, { type: "REM", minutes: "90" }] },
} });

test("a night belongs to the morning it ended; naps are left out", () => {
  const out = mainSleeps([
    night("2026-03-03T04:00:00Z", "2026-03-03T11:30:00Z", 400, true), // 11pm to 6:30am New York
    night("2026-03-03T19:00:00Z", "2026-03-03T19:40:00Z", 35, false), // an afternoon nap
  ]);
  assert.deepEqual(Object.keys(out), ["2026-03-03"]);
  assert.equal(out["2026-03-03"].asleepMin, 400);
  assert.equal(out["2026-03-03"].inBedMin, 430);
  assert.deepEqual(out["2026-03-03"].stages, { awake: 30, light: 200, deep: 60, rem: 90 });
});

test("with no main-sleep mark, the longest session that morning wins", () => {
  const out = mainSleeps([
    night("2026-03-03T04:00:00Z", "2026-03-03T07:00:00Z", 150),
    night("2026-03-03T07:30:00Z", "2026-03-03T11:30:00Z", 210),
  ]);
  assert.equal(out["2026-03-03"].asleepMin, 210);
});

test("rollup values are read whatever their field is called", () => {
  assert.equal(numberIn({ civilStartTime: { date: { year: 2026 } }, totalCalories: { kcalSum: 2345.6 } }, ["civilStartTime", "civilEndTime"]), 2345.6);
  assert.equal(numberIn({ steps: { countSum: "8123" } }), 8123);
  assert.equal(numberIn({}), null);
});

test("a watch workout gets a kind, minutes and calories; a Peloton class it also caught is matched", () => {
  const w = toWorkout({ name: "users/me/dataTypes/exercise/dataPoints/abc", exercise: {
    interval: { startTime: "2026-03-04T12:02:00Z", endTime: "2026-03-04T12:33:00Z" },
    exerciseType: "STRENGTH_TRAINING", activeDuration: "1800s", metricsSummary: { caloriesKcal: 210.4 } } });
  assert.deepEqual(w, { id: "abc", kind: "strength", name: "Strength training", start: "2026-03-04T12:02:00Z", minutes: 30, kcal: 210, end: "2026-03-04T12:33:00Z" });
  assert.equal(matchPeloton(w, [{ id: "p1", start: "2026-03-04T12:00:00.000Z" }, { id: "p2", start: "2026-03-04T18:00:00.000Z" }]), "p1");
  assert.equal(matchPeloton(w, [{ id: "p2", start: "2026-03-04T18:00:00.000Z" }]), null);
  assert.equal(toWorkout({ exercise: { interval: { startTime: "2026-03-04T12:00:00Z", endTime: "2026-03-04T12:45:00Z" }, exerciseType: "WALKING" } }).kind, "walk");
});

test("dates step across months, and shapes keep names without values", () => {
  assert.equal(addDay("2026-02-27", 2), "2026-03-01");
  assert.deepEqual(shapeOf({ a: 1, b: [{ c: "x" }] }), { a: "number", b: [{ c: "string" }] });
});

import { average, hm, nights, watchOnly, weekRows } from "../js/sleep-core.js";
import { addDays } from "../js/dates.js";

test("nights and averages leave missing nights out rather than counting them as short", () => {
  const rows = { "body/2026-03-02": { sleep: { asleepMin: 420, stages: { deep: 60, rem: 90, light: 250, awake: 20 } } },
    "body/2026-03-04": { sleep: { asleepMin: 380 } } };
  const list = nights((k) => rows[k], "2026-03-04", 3, addDays);
  assert.deepEqual(list.map((x) => x.date), ["2026-03-02", "2026-03-03", "2026-03-04"]);
  assert.equal(list[1].night, null);
  const avg = average(list);
  assert.equal(avg.asleepMin, 400);
  assert.equal(avg.nights, 2);
  assert.deepEqual(avg.stages, { deep: 60, rem: 90, light: 250, awake: 20 });
  assert.equal(hm(437), "7h 17m");
  assert.equal(hm(480), "8h");
  assert.equal(hm(58), "58m");
});

test("seven days count a Peloton class once, even when the watch caught it too", () => {
  const rows = { "body/2026-03-04": { kcalOut: 2500, sleep: { asleepMin: 400 },
    workouts: [{ id: "a", start: "2026-03-04T12:00:00Z", peloton: "p1" }, { id: "b", start: "2026-03-04T22:00:00Z" }] } };
  const week = weekRows({ get: (k) => rows[k], today: "2026-03-04", addDays, foodKcal: () => null,
    workoutsOn: (d) => (d === "2026-03-04" ? [{ id: "p1" }] : []) });
  assert.equal(week.length, 7);
  assert.deepEqual(week.at(-1), { date: "2026-03-04", kcalIn: null, kcalOut: 2500, asleepMin: 400, workouts: 2 });
  assert.deepEqual(watchOnly([{ key: "body/2026-03-04", value: rows["body/2026-03-04"] }]).map((w) => w.id), ["b"]);
});

import { watchBurn } from "../js/body-core.js";
import { series } from "../js/sleep-core.js";

test("the watch's burn averages full days only, and waits for ten of them", () => {
  const out = { "2026-03-10": 2600, "2026-03-09": 2400 };
  for (let i = 3; i <= 12; i++) out[addDays("2026-03-11", -i)] = 2500;
  const w = watchBurn({ kcalOutOn: (d) => out[d] ?? null, today: "2026-03-11", addDays });
  assert.deepEqual(w, { avg: 2500, days: 12 });
  assert.equal(watchBurn({ kcalOutOn: () => null, today: "2026-03-11", addDays }), null);
});

test("heart lines keep gaps and need three readings", () => {
  const rows = { "body/2026-03-01": { restingHr: 55 }, "body/2026-03-03": { restingHr: 53 }, "body/2026-03-04": { restingHr: 54 } };
  const s = series((k) => rows[k], "2026-03-04", 4, addDays, "restingHr");
  assert.deepEqual(s.points.map((p) => p.v), [55, null, 53, 54]);
  assert.equal(s.last, 54);
  assert.equal(s.avg, 54);
  assert.equal(series((k) => rows[k], "2026-03-04", 4, addDays, "hrv"), null);
});
