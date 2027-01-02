// Keeping the 5-minute calendar sync quiet (supabase/functions/alfred-gtasks/quiet.js): it writes only what changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sameData, calendarDaysToWrite, stateWorthSaving } from "../supabase/functions/alfred-gtasks/quiet.js";
import { launcherRow, rowChanged } from "../supabase/functions/alfred-gtasks/pose.js";

// What jsonb hands back: the same value with its keys re-sorted (shorter keys first, then alphabetical).
const jsonb = (v) => JSON.parse(JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, x[k]])) : x)));

const ev = (id, title, start, end) => ({ id, rid: null, title, allDay: false, start, end, alfred: title.startsWith("◆") });
const mon = [ev("a", "◆ Piano", "2027-01-04T21:00:00-05:00", "2027-01-04T21:30:00-05:00")];
const tue = [ev("b", "Dentist", "2027-01-05T10:00:00-05:00", "2027-01-05T11:00:00-05:00")];

test("quiet.js stands alone, so the edge function deploys without the site's files", () => {
  const src = readFileSync(new URL("../supabase/functions/alfred-gtasks/quiet.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /^import /m);
});

test("a row read back from jsonb still counts as the same", () => {
  const row = { day: "2027-01-04", events: mon, at: "x" };
  assert.notEqual(JSON.stringify(jsonb(row).events), JSON.stringify(mon), "the old comparison never matched");
  assert.equal(sameData(jsonb(row).events, mon), true);
  assert.equal(sameData({ a: 1, b: undefined }, { a: 1 }), true);
  assert.equal(sameData([1, 2], [2, 1]), false);
  assert.equal(sameData({ a: null }, { a: 0 }), false);
});

test("only new or changed calendar days are written", () => {
  const saved = { "2027-01-04": jsonb({ day: "2027-01-04", events: mon, at: "old" }), "2027-01-05": jsonb({ day: "2027-01-05", events: [], at: "old" }) };
  assert.deepEqual(calendarDaysToWrite(saved, { "2027-01-04": mon, "2027-01-05": [] }), [], "nothing changed: nothing written");
  assert.deepEqual(calendarDaysToWrite(saved, { "2027-01-04": mon, "2027-01-05": tue, "2027-01-06": [] }), ["2027-01-05", "2027-01-06"]);
  const moved = [{ ...mon[0], start: "2027-01-04T20:00:00-05:00" }];
  assert.deepEqual(calendarDaysToWrite(saved, { "2027-01-04": moved }), ["2027-01-04"], "a moved block is a change");
});

test("the sync's state is saved when something changed, else hourly", () => {
  const was = jsonb({ map: { e1: "g1" }, lastSync: "2027-01-04T12:00:00.000Z", lastError: null,
    calendar: { ok: true, at: "2027-01-04T12:00:00.000Z", events: [1, 0] }, launcher: { pose: "tea", written: false } });
  const next = (over = {}, at = "2027-01-04T12:05:00.000Z") => ({ map: { e1: "g1" }, lastSync: at, lastError: null,
    calendar: { ok: true, at, events: [1, 0] }, launcher: { pose: "tea", written: false }, ...over });
  const five = new Date("2027-01-04T12:05:00Z");
  assert.equal(stateWorthSaving(was, next(), five), false, "only the timestamps moved");
  assert.equal(stateWorthSaving(was, next({ map: { e1: "g1", e2: "g2" } }), five), true, "a new errand on the watch");
  assert.equal(stateWorthSaving(was, next({ calendar: { ok: false, needsPermission: true, at: "x" } }), five), true);
  assert.equal(stateWorthSaving(was, next({ launcher: { pose: "walk", written: true, moments: 9 } }), five), true);
  assert.equal(stateWorthSaving(was, next({}, "2027-01-04T12:55:00.000Z"), new Date("2027-01-04T12:55:00Z")), false);
  assert.equal(stateWorthSaving(was, next({}, "2027-01-04T13:00:00.000Z"), new Date("2027-01-04T13:00:00Z")), true, "hourly heartbeat");
  assert.equal(stateWorthSaving(null, next(), five), true);
});

test("the tile's row isn't rewritten just because jsonb re-sorted its moments", () => {
  const events = [ev("w", "◆ Walk Mara", "2027-01-04T12:15:00-05:00", "2027-01-04T12:45:00-05:00")];
  const now = new Date("2027-01-04T10:00:00-05:00"), later = new Date("2027-01-04T10:05:00-05:00");
  const saved = jsonb(launcherRow({ events, now }));
  assert.equal(rowChanged(saved, launcherRow({ events, now: later }), later), false);
  assert.equal(rowChanged(saved, launcherRow({ events: [], now: later }), later), true, "the walk went: moments changed");
});
