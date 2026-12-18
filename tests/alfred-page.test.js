// The Alfred page (alfred.html, js/alfred-page.js): which pose shows, from the launcher row, the calendar or the clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { POSES, poseForTitle, pickPose, dayMoments, restingPose, rowFresh, dueFollowups, freshReading, isEvening } from "../js/alfred-page.js";
import { SCENE } from "../js/alfred-scene.js";
import { existsSync } from "node:fs";

const at = (s) => new Date(s); // local time in tests (TZ set in setup)
const ev = (title, from, to, day = "2026-12-18", extra = {}) => ({ id: title, title, start: new Date(`${day}T${from}:00`).toISOString(), end: new Date(`${day}T${to}:00`).toISOString(), ...extra });

test("every pose has a picture in the room, and every picture exists", () => {
  for (const p of Object.keys(POSES)) assert.ok(SCENE.poses[p], `no scene for ${p}`);
  for (const [p, c] of Object.entries(SCENE.poses)) for (const f of c.frames) {
    assert.ok(existsSync(new URL("../img/alfred/" + f.img, import.meta.url)), f.img);
    if (f.blink) assert.ok(existsSync(new URL("../img/alfred/" + f.blink.img, import.meta.url)), f.blink.img);
  }
  for (const r of ["room", "room-nohat", "room-evening", "room-nohat-evening"]) assert.ok(existsSync(new URL(`../img/alfred/${r}.png`, import.meta.url)));
});

test("calendar titles map to poses, and appointments don't", () => {
  assert.equal(poseForTitle("◆ Writing · Short piece: second draft"), "writing");
  assert.equal(poseForTitle("◆ Writing Club"), "writing-club");
  assert.equal(poseForTitle("◆ Walk Mara"), "walk");
  assert.equal(poseForTitle("◆ Mara games"), "mara-games");
  assert.equal(poseForTitle("◆ Piano"), "piano");
  assert.equal(poseForTitle("◆ Workout"), "workout");
  assert.equal(poseForTitle("◆ Texts · two friends"), "texts");
  assert.equal(poseForTitle("Dolphins at Jets"), "dolphins");
  assert.equal(poseForTitle("Dentist"), null);
});

test("a fresh launcher row wins, its moment first", () => {
  const row = { pose: "tea", line: "Nothing pressing.", date: "2026-12-18", moments: [{ from: "12:15", to: "12:45", pose: "walk", line: "Out we go." }] };
  assert.deepEqual(pickPose({ row, now: at("2026-12-18T12:20:00") }), { pose: "walk", line: "Out we go.", from: "row" });
  assert.deepEqual(pickPose({ row, now: at("2026-12-18T15:00:00") }), { pose: "tea", line: "Nothing pressing.", from: "row" });
  assert.equal(pickPose({ row: { ...row, pose: "juggling" }, now: at("2026-12-18T15:00:00") }).pose, "standby");
});

test("a stale row is ignored; yesterday's still counts until 4 am", () => {
  const row = { pose: "tea", line: "x", date: "2026-12-17" };
  assert.equal(rowFresh(row, at("2026-12-18T03:00:00")), true);
  assert.equal(rowFresh(row, at("2026-12-18T05:00:00")), false);
  assert.equal(rowFresh({ ...row, date: "2026-12-18", validUntil: "2026-12-18T10:00:00Z" }, at("2026-12-18T12:00:00Z")), false);
});

test("without a row: the event we're in, then one coming up, then the clock", () => {
  const events = [ev("◆ Walk Mara", "12:15", "12:45"), ev("Dinner out", "19:00", "21:00")];
  assert.equal(pickPose({ events, now: at("2026-12-18T12:20:00") }).pose, "walk");
  assert.equal(pickPose({ events, now: at("2026-12-18T12:07:00") }).pose, "walk", "ten minutes early");
  assert.equal(pickPose({ events, now: at("2026-12-18T18:40:00") }).pose, "leave");
  assert.equal(pickPose({ events, now: at("2026-12-18T19:30:00") }).pose, "leave", "out at it");
  assert.equal(pickPose({ events, now: at("2026-12-18T14:00:00") }).from, "clock");
});

test("work meetings show as a meeting with no topic", () => {
  const meetings = [{ day: "2026-12-18", id: "B", start: "10:00", end: "11:00" }];
  const p = pickPose({ meetings, now: at("2026-12-18T10:30:00") });
  assert.equal(p.pose, "meeting");
  assert.equal(p.moment.title, "Meeting");
  assert.ok(!JSON.stringify(dayMoments({ meetings }, "2026-12-18")).includes('"B"'));
});

test("resting poses follow the clock", () => {
  assert.equal(restingPose(at("2026-12-18T06:30:00")), "planning");
  assert.equal(restingPose(at("2026-12-18T14:00:00")), "standby"); // a Friday
  assert.equal(restingPose(at("2026-12-19T14:00:00")), "tea");     // a Saturday
  assert.equal(restingPose(at("2026-12-18T20:00:00")), "armchair");
  assert.equal(restingPose(at("2026-12-18T23:30:00")), "off-duty");
  assert.equal(isEvening(at("2026-12-18T17:00:00")), true);
  assert.equal(isEvening(at("2026-06-18T17:00:00")), false);
});

test("follow-ups due and fresh reading", () => {
  const rows = [{ key: "followups/a", value: { what: "A", status: "open", checkOn: "2026-12-18" } },
    { key: "followups/b", value: { what: "B", status: "open", checkOn: "2026-12-20" } },
    { key: "followups/c", value: { what: "C", status: "done" } }];
  assert.deepEqual(dueFollowups(rows, "2026-12-18").map((f) => f.id), ["a"]);
  const now = at("2026-12-18T12:00:00");
  const items = [{ kind: "read", savedAt: "2026-12-17T10:00:00Z" }, { kind: "read", savedAt: "2026-12-01T10:00:00Z" }, { kind: "read", savedAt: "2026-12-17T10:00:00Z", readAt: "x" }];
  assert.equal(freshReading(items, now).length, 1);
});
