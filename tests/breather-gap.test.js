// The Breather's gap rule (supabase/functions/breather/gap.js): tap only just after a meeting ends, with ten free minutes ahead.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { busyBlocks, isDayOff, shouldTap, nyClock } from "../supabase/functions/breather/gap.js";

const DAY = "2026-12-10"; // a Thursday
const m = (hhmm) => { const [h, mm] = hhmm.split(":").map(Number); return h * 60 + mm; };
const meet = (start, end, day = DAY) => ({ day, id: "a", start, end });
const ev = (start, end, extra = {}) => ({ start: `${DAY}T${start}:00-05:00`, end: `${DAY}T${end}:00-05:00`, allDay: false, ...extra });
const base = { weekday: 4, day: DAY, planBlocks: [], events: [], running: null, nowMs: Date.parse(`${DAY}T12:00:00-05:00`), settings: {}, taps: [], notToday: false };
const at = (hhmm, over = {}) => shouldTap({ ...base, nowMin: m(hhmm), nowMs: Date.parse(`${DAY}T${hhmm}:00-05:00`), ...over });

test("busyBlocks merges the day's meetings and timed events, in minutes", () => {
  const b = busyBlocks({ day: DAY, planBlocks: [meet("11:00", "11:30"), meet("11:20", "11:45"), meet("09:00", "09:30", "2026-12-11")],
    events: [ev("14:00", "14:30"), { start: DAY, end: "2026-12-11", allDay: true, title: "Bins" }] });
  assert.deepEqual(b, [{ start: m("11:00"), end: m("11:45") }, { start: m("14:00"), end: m("14:30") }]);
});

test("taps just after a meeting ends, saying how long there is", () => {
  assert.deepEqual(at("11:42", { planBlocks: [meet("11:00", "11:35"), meet("12:00", "12:30")] }), { window: 0, minutes: 18 });
});

test("no tap once the meeting ended more than ten minutes ago", () => {
  assert.equal(at("11:50", { planBlocks: [meet("11:00", "11:35"), meet("12:30", "13:00")] }), null);
});

test("no tap on a morning with no meetings: an empty slot isn't a break", () => {
  assert.equal(at("11:20"), null);
  assert.equal(at("12:00"), null);
});

test("no tap when the next thing is under ten minutes away", () => {
  assert.equal(at("11:36", { planBlocks: [meet("11:00", "11:35"), meet("11:40", "12:00")] }), null);
});

test("no tap at the weekend", () => {
  assert.equal(at("11:42", { weekday: 6, planBlocks: [meet("11:00", "11:35")] }), null);
});

test("no tap on a day off", () => {
  for (const title of ["Holiday", "day OFF", "Away", "Vacation", "Annual leave"]) {
    assert.equal(at("11:42", { planBlocks: [meet("11:00", "11:35")], events: [{ start: DAY, end: "2026-12-11", allDay: true, title }] }), null, title);
  }
  assert.equal(isDayOff([{ allDay: true, title: "Bin day" }]), false);
  assert.equal(isDayOff([{ allDay: false, title: "Holiday party" }]), false);
});

test("no tap while a Focus Room session is running, but a stale one doesn't count", () => {
  const blocks = { planBlocks: [meet("11:00", "11:35")] };
  assert.equal(at("11:42", { ...blocks, running: { start: `${DAY}T11:38:00-05:00`, minutes: 25 } }), null);
  assert.ok(at("11:42", { ...blocks, running: { start: `${DAY}T10:00:00-05:00`, minutes: 25 } }));
});

test("one tap per window", () => {
  assert.equal(at("11:42", { planBlocks: [meet("11:00", "11:35")], taps: [{ window: 0 }] }), null);
  assert.ok(at("14:52", { planBlocks: [meet("14:00", "14:45")], taps: [{ window: 0 }] }));
});

test("no tap after Not today", () => {
  assert.equal(at("11:42", { planBlocks: [meet("11:00", "11:35")], notToday: true }), null);
});

test("a meeting ending just before the window counts when the gap reaches into it", () => {
  assert.deepEqual(at("11:15", { planBlocks: [meet("10:30", "11:10"), meet("11:40", "12:00")] }), { window: 0, minutes: 25 });
});

test("the afternoon window is window 1, and a free run is capped at 30 minutes", () => {
  assert.deepEqual(at("14:50", { planBlocks: [meet("14:00", "14:45")] }), { window: 1, minutes: 30 });
});

test("calendar events end meetings too", () => {
  assert.deepEqual(at("14:35", { events: [ev("14:00", "14:30"), ev("15:00", "15:30")] }), { window: 1, minutes: 25 });
});

test("settings can move the windows and the minimum", () => {
  const s = { windows: [{ from: "10:00", to: "10:45" }], minMinutes: 20 };
  assert.ok(at("10:20", { settings: s, planBlocks: [meet("09:30", "10:15")] }));
  assert.equal(at("11:42", { settings: s, planBlocks: [meet("11:00", "11:35")] }), null);
  assert.equal(at("10:20", { settings: s, planBlocks: [meet("09:30", "10:15"), meet("10:35", "11:00")] }), null);
});

test("nyClock gives New York's date, weekday and minutes", () => {
  assert.deepEqual(nyClock(new Date("2026-12-10T16:42:00Z")), { day: "2026-12-10", weekday: 4, nowMin: m("11:42") });
  assert.deepEqual(nyClock(new Date("2026-07-10T15:42:00Z")), { day: "2026-07-10", weekday: 5, nowMin: m("11:42") });
});

import { runningRow } from "../js/focus-core.js";

test("runningRow says when a Focus session started and how long the whole plan runs", () => {
  const phases = [{ k: "settle", s: 120 }, { k: "focus", s: 1500 }, { k: "break", s: 300 }, { k: "focus", s: 1500 }];
  assert.deepEqual(runningRow(phases, Date.parse("2026-12-10T16:00:00Z")), { start: "2026-12-10T16:00:00.000Z", minutes: 57 });
  assert.deepEqual(runningRow([], 0), { start: "1970-01-01T00:00:00.000Z", minutes: 0 });
});

// ---------- Final review fixes ----------

test("a day off that started earlier in the week still counts", () => {
  const away = { allDay: true, title: "Away", start: "2026-12-08", end: "2026-12-12" }; // Tue to Fri, end is exclusive
  assert.equal(isDayOff([away], "2026-12-10"), true);
  assert.equal(isDayOff([away], "2026-12-12"), false);
  assert.equal(at("11:42", { planBlocks: [meet("11:00", "11:35")], events: [], allDay: [away] }), null);
});

test("the day-off words: holidays, PTO and OOO count; a kick-off or an away game doesn't", () => {
  const off = (title) => isDayOff([{ allDay: true, title, start: DAY, end: "2026-12-11" }], DAY);
  for (const t of ["Holidays", "PTO", "OOO", "Day off", "Annual leave", "On vacation"]) assert.equal(off(t), true, t);
  for (const t of ["Season kick-off", "Dolphins away game", "Bins"]) assert.equal(off(t), false, t);
});
