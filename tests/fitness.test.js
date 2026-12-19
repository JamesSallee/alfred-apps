// Freshness and effort (js/fitness-core.js) and the watch's heart rate and route fingerprints
// (supabase/functions/google-health/shape.js). Made-up figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as F from "../js/fitness-core.js";
import { addDays, mondayOf } from "../js/dates.js";
import { hrHistogram, routeFingerprint, tcxPoints, toWorkout } from "../supabase/functions/google-health/shape.js";

const dayOf = (iso) => iso.slice(0, 10);

test("zones and load: harder minutes count more, under half of maximum counts nothing", () => {
  // max 200: 100 bpm is 50%, 180 is 90%
  const z = F.zonesFromHist({ 80: 600, 120: 600, 180: 600 }, 200);
  assert.deepEqual(z.map(Math.round), [0, 10, 0, 0, 10]);
  assert.equal(F.edwards(z), 10 * 2 + 10 * 5);
  assert.equal(F.edwards([10, 0, 0, 0, 0]), 10);
});

test("no heart rate: an estimate from minutes and kind, marked soft", () => {
  const out = F.sessionsByDay({ dayOf, maxHr: 190,
    peloton: [{ id: "p1", start: "2026-03-02T12:00:00Z", title: "30 min Full Body", minutes: 30, kind: "strength", hr: null }],
    watch: [] });
  assert.equal(out["2026-03-02"][0].load, 60);
  assert.equal(out["2026-03-02"][0].soft, true);
});

test("a class both the watch and Peloton recorded counts once, from the watch's heart rate", () => {
  const out = F.sessionsByDay({ dayOf, maxHr: 200,
    peloton: [{ id: "p1", start: "2026-03-02T12:00:00Z", title: "Ride", minutes: 20, kind: "cardio", hr: { zones: [0, 20, 0, 0, 0] } }],
    watch: [{ day: "2026-03-02", workouts: [
      { id: "w1", start: "2026-03-02T12:02:00Z", kind: "cardio", minutes: 20, peloton: "p1", hrHist: { 150: 1200 } },
      { id: "w2", start: "2026-03-02T18:00:00Z", kind: "walk", minutes: 40, name: "Walk" },
    ] }] });
  const list = out["2026-03-02"];
  assert.equal(list.length, 2);
  assert.equal(list[0].id, "p1");
  assert.equal(list[0].load, 60); // 20 min at 77% = zone 3
  assert.equal(list[0].soft, false);
  assert.equal(list[1].load, 40);
});

test("Peloton's own zones are used when the watch didn't record the class", () => {
  const out = F.sessionsByDay({ dayOf, maxHr: null, watch: [],
    peloton: [{ id: "p1", start: "2026-03-02T12:00:00Z", minutes: 30, kind: "cardio", hr: { zones: [5, 10, 10, 5, 0] } }] });
  assert.equal(out["2026-03-02"][0].load, 5 + 20 + 30 + 20);
});

test("the maximum: James's own wins, else the highest seen", () => {
  assert.equal(F.maxHrOf({ settings: { maxHr: 185 }, seen: [190] }), 185);
  assert.equal(F.maxHrOf({ settings: {}, seen: [170, 188, 90, 260] }), 188);
  assert.equal(F.maxHrOf({ settings: {}, seen: [] }), null);
});

/** Steady days of `load`, then whatever `tail` says. */
function run(steadyDays, load, tail) {
  const loads = {};
  let d = "2026-01-01";
  for (let i = 0; i < steadyDays; i++, d = addDays(d, 1)) loads[d] = load;
  for (const x of tail) { loads[d] = x; d = addDays(d, 1); }
  return F.series({ loads, first: "2026-01-01", last: addDays(d, -1), addDays });
}

test("words: steady is Building, a rest day after it is Fresh, a run of hard days earns rest", () => {
  assert.equal(run(60, 50, []).at(-1).state, "building");
  assert.equal(run(60, 50, [0]).at(-1).state, "fresh");
  assert.equal(run(60, 50, [120, 120, 120]).at(-1).state, "rest");
});

test("a long gap is Easing back, never anything sterner", () => {
  const rows = run(60, 50, Array(12).fill(0));
  assert.equal(rows.at(-1).state, "easing");
  assert.ok(Object.values(F.WORDS).every((w) => !/los|lost|drop/i.test(w.line)));
});

test("under four weeks of history says it's still learning", () => {
  assert.equal(run(10, 50, []).at(-1).learning, true);
  assert.equal(run(40, 50, []).at(-1).learning, false);
});

function weeks(loads, cur, { light = false } = {}) {
  const t = "2026-03-18"; // a Wednesday
  const m = mondayOf(t);
  const ws = loads.map((load, i) => ({ monday: addDays(m, -7 * (loads.length - i)), load, light: false, started: true }));
  ws.push({ monday: m, load: cur, light, started: true });
  return { weeks: ws, today: t, addDays };
}

test("effort: the middle half of twelve weeks is usual; a week in progress below it just says so far", () => {
  const past = [200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300, 310];
  const w = F.weekEffort(weeks(past, 260));
  assert.equal(w.place, "within");
  assert.equal(w.low, 228);
  assert.equal(w.high, 283);
  assert.equal(F.weekEffort(weeks(past, 100)).place, "sofar");
  assert.equal(F.weekEffort(weeks(past, 400)).place, "above");
});

test("effort: a light week is never read as a dip; under four weeks it is still learning", () => {
  const past = [200, 210, 220, 230, 240, 250];
  assert.equal(F.weekEffort(weeks(past, 100, { light: true })).place, "light");
  assert.equal(F.weekEffort(weeks([200, 210], 100)).place, "learning");
});

test("the watch's session summary: heart rate, distance and pace", () => {
  const w = toWorkout({ name: "users/me/dataTypes/exercise/dataPoints/x1", exercise: {
    exerciseType: "WALKING", interval: { startTime: "2026-03-02T12:00:00Z", endTime: "2026-03-02T12:40:00Z" },
    activeDuration: "2400s",
    metricsSummary: { caloriesKcal: 180, distanceMillimeters: 3200000, averageHeartRateBeatsPerMinute: "104", averagePaceSecondsPerMeter: 0.75 } } });
  assert.equal(w.kind, "walk");
  assert.equal(w.end, "2026-03-02T12:40:00Z");
  assert.equal(w.hrAvg, 104);
  assert.equal(w.distanceM, 3200);
  assert.equal(w.paceSPerKm, 750);
});

test("heart-rate samples become seconds per 5-bpm band, gaps capped", () => {
  const s = (t, bpm) => ({ heartRate: { sampleTime: { physicalTime: `2026-03-02T12:00:${String(t).padStart(2, "0")}Z` }, beatsPerMinute: String(bpm) } });
  const h = hrHistogram([s(0, 141), s(10, 143), s(20, 152), s(59, 150)]);
  assert.deepEqual(h.hist, { 140: 20, 150: 35 }); // 10 + 10, then 30 (capped) + 5
  assert.equal(h.max, 152);
  assert.equal(hrHistogram([]), null);
});

/** A made-up square loop of about 2 km near nowhere in particular. */
function square(lat = 10, lon = 20, side = 0.0045) {
  const pts = [];
  const corners = [[0, 0], [side, 0], [side, side], [0, side], [0, 0]];
  for (let c = 0; c < 4; c++) for (let k = 0; k < 10; k++) {
    const f = k / 10, a = corners[c], b = corners[c + 1];
    pts.push([lat + a[0] + f * (b[0] - a[0]), lon + a[1] + f * (b[1] - a[1])]);
  }
  pts.push([lat, lon]);
  return pts;
}

test("TCX trackpoints are read; a route becomes a fingerprint with no coordinates in it", () => {
  const xml = `<Trackpoint><Time>x</Time><Position><LatitudeDegrees>10.5</LatitudeDegrees><LongitudeDegrees>-20.25</LongitudeDegrees></Position></Trackpoint>`;
  assert.deepEqual(tcxPoints(xml), [[10.5, -20.25]]);
  const fp = routeFingerprint(square());
  assert.equal(fp.loop, true);
  assert.equal(fp.dirs.length, 12);
  assert.match(fp.cell, /^[0-9a-f]{8}$/);
  assert.ok(!JSON.stringify(fp).includes("10."), "no latitude in the row");
  assert.deepEqual(routeFingerprint(square()), fp, "the same walk, the same fingerprint");
  assert.notEqual(routeFingerprint(square(10.3, 20)).cell, fp.cell, "a walk elsewhere starts in another cell");
  assert.equal(routeFingerprint(square().slice(0, 5)), null);
});

test("a Peloton class keeps its class length, alone or matched to the watch (goals count full classes by it)", () => {
  const out = F.sessionsByDay({ dayOf, maxHr: 190,
    peloton: [
      { id: "p1", start: "2026-03-02T12:00:00Z", minutes: 18, classMinutes: 20, kind: "strength", hr: null },
      { id: "p2", start: "2026-03-03T12:00:00Z", minutes: 19, classMinutes: 30, kind: "strength", hr: null },
    ],
    watch: [{ day: "2026-03-03", workouts: [{ id: "w1", start: "2026-03-03T12:01:00Z", kind: "strength", minutes: 19, peloton: "p2" }] }] });
  assert.equal(out["2026-03-02"][0].classMinutes, 20);
  assert.equal(out["2026-03-03"][0].classMinutes, 30);
});
