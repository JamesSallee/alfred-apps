// The launcher row: Alfred's pose for the phone's tile (supabase/functions/alfred-gtasks/pose.js).
// Times are New York times written with their offset, so the tests read the same in any time zone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POSES, poseForTitle, dayRuns, launcherRow, rowChanged, isOut, isGame } from "../supabase/functions/alfred-gtasks/pose.js";
import { readFileSync } from "node:fs";

const at = (s) => new Date(s + "-05:00");
const ev = (title, from, to, day = "2026-12-18", extra = {}) => ({ id: title, title, start: `${day}T${from}:00-05:00`, end: `${day}T${to}:00-05:00`, ...extra });
const DAY = [ev("◆ Writing · Short piece: second draft", "08:00", "08:30"), ev("◆ Walk Mara", "12:15", "12:45"), ev("Dinner out", "19:00", "21:00"), ev("◆ Piano", "21:15", "21:45")];

test("pose.js stands alone, so the edge function deploys without the site's files", () => {
  const src = readFileSync(new URL("../supabase/functions/alfred-gtasks/pose.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /^import /m);
});

test("calendar titles map to poses, and appointments don't", () => {
  assert.equal(poseForTitle("◆ Writing · Short piece: second draft"), "writing");
  assert.equal(poseForTitle("◆ Writing Club"), "writing-club");
  assert.equal(poseForTitle("◆ Walk Mara"), "walk");
  assert.equal(poseForTitle("◆ Mara games"), "mara-games");
  assert.equal(poseForTitle("◆ Workout"), "workout");
  assert.equal(poseForTitle("◆ Texts · two friends"), "texts");
  assert.equal(poseForTitle("Dolphins at Jets"), "dolphins");
  assert.equal(poseForTitle("Dentist"), null);
});

test("the day's moments cover the day in launcher-readable runs", () => {
  const runs = dayRuns({ events: DAY, meetings: [{ day: "2026-12-18", id: "B", start: "10:00", end: "11:00" }] }, "2026-12-18");
  assert.equal(runs[0].from, "00:00");
  assert.equal(runs.at(-1).to, "23:59");
  for (const r of runs) {
    assert.match(r.from, /^\d\d:\d\d$/); assert.match(r.to, /^\d\d:\d\d$/);
    assert.ok(r.to > r.from, `${r.from}-${r.to}`); assert.ok(r.pose in POSES);
  }
  for (let i = 1; i < runs.length; i++) assert.equal(runs[i].from, runs[i - 1].to, "no gaps, no overlaps");
  const poseAt = (t) => runs.find((r) => r.from <= t && t < r.to).pose;
  assert.equal(poseAt("08:10"), "writing");
  assert.equal(poseAt("10:30"), "meeting");
  assert.equal(poseAt("12:20"), "walk");
  assert.equal(poseAt("18:40"), "leave", "half an hour before going out");
  assert.equal(poseAt("19:30"), "leave");
  assert.equal(poseAt("21:20"), "piano");
  assert.equal(poseAt("23:30"), "off-duty");
  assert.ok(!JSON.stringify(runs).includes('"B"'), "never a meeting's topic");
});

test("Family meals: out gets the pocket watch, at home leaves him be", () => {
  assert.equal(isOut("◆ Dinner with Maggie"), false);
  assert.equal(isOut("◆ Dinner at home"), false);
  assert.equal(isOut("◆ Dinner at the Corner Bistro"), true);
  assert.equal(isOut("◆ Dinner out"), true);
  assert.equal(isOut("◆ Dinner with Maggie", "Somewhere, 1 Main St"), true);
  const fam = (title, from, to, out) => ev(title, from, to, "2026-12-18", { alfred: true, family: true, out });
  const runs = dayRuns({ events: [fam("◆ Dinner with Maggie", "18:30", "19:30", false), fam("◆ Dinner at the Corner Bistro", "20:30", "21:30", true)] }, "2026-12-18");
  const poseAt = (t) => runs.find((r) => r.from <= t && t < r.to).pose;
  assert.equal(poseAt("18:45"), "tea", "dinner at home: as he was");
  assert.equal(poseAt("20:05"), "leave", "half an hour before a dinner out");
  assert.equal(poseAt("21:00"), "leave");
});

test("a Dolphins game from the shared calendar puts him in his scarf for the game", () => {
  assert.equal(isGame("🐬 - Miami Dolphins @ GB"), true);
  assert.equal(isGame("Dinner with Maggie"), false);
  assert.equal(isGame("🏒 Cornell vs Harvard"), true);
  assert.equal(isGame("Cornell Big Red Hockey @ Yale"), true);
  assert.equal(isGame("Cornell reunion drinks"), false);
  assert.equal(poseForTitle("Cornell hockey vs Clarkson"), "dolphins");
  const game = ev("🐬 - Miami Dolphins @ GB", "13:00", "16:00", "2026-12-20", { alfred: false, game: true });
  const runs = dayRuns({ events: [game] }, "2026-12-20");
  const poseAt = (t) => runs.find((r) => r.from <= t && t < r.to).pose;
  assert.equal(poseAt("12:45"), "tea", "no pocket watch before a game at home");
  assert.equal(poseAt("14:45"), "dolphins");
  assert.equal(poseAt("16:00"), "tea");
  assert.equal(launcherRow({ events: [game], now: at("2026-12-20T14:45:00") }).pose, "dolphins");
});

test("the launcher row: required fields, no validUntil, the pose now", () => {
  const r = launcherRow({ events: DAY, now: at("2026-12-18T12:20:00") });
  assert.equal(r.pose, "walk"); assert.equal(r.date, "2026-12-18"); assert.ok(r.updatedAt);
  assert.equal("validUntil" in r, false);
  assert.equal(launcherRow({ events: DAY, now: at("2026-12-18T23:50:00") }).pose, "off-duty");
  assert.equal(launcherRow({ now: at("2026-12-19T14:00:00") }).pose, "tea", "Saturday afternoon");
  assert.equal(launcherRow({ now: at("2026-12-18T14:00:00") }).pose, "standby", "Friday afternoon");
});

test("the sync only rewrites the row when something changed, or it's getting old", () => {
  const a = launcherRow({ events: DAY, now: at("2026-12-18T12:20:00") });
  assert.equal(rowChanged(a, launcherRow({ events: DAY, now: at("2026-12-18T12:25:00") }), at("2026-12-18T12:25:00")), false);
  assert.equal(rowChanged(a, launcherRow({ events: DAY, now: at("2026-12-18T12:50:00") }), at("2026-12-18T12:50:00")), true, "pose changed");
  assert.equal(rowChanged(a, launcherRow({ events: DAY.slice(1), now: at("2026-12-18T12:25:00") }), at("2026-12-18T12:25:00")), true, "calendar changed");
  assert.equal(rowChanged(null, a), true);
});
