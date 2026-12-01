import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMES, weekOf, slotPlan, ticksFor, weekTicks, rate, readiness, postWindow, whoFrom, game } from "../js/clubhouse.js";

test("every syllabus game exists and has steps", () => {
  for (const g of GAMES) assert.ok(g.steps.length >= 3, g.id);
  for (let d = 0; d < 35; d += 7) for (const id of weekOf(`2026-12-${String(7 + Math.min(d, 24)).padStart(2, "0")}`).focus) assert.ok(game(id), id);
});

test("the week follows the start date and the phase", () => {
  assert.equal(weekOf("2026-12-01").n, 0);
  assert.equal(weekOf("2026-12-01").title, "Getting ready");
  assert.deepEqual(weekOf("2026-12-07").focus, ["name", "find", "mat"]);
  assert.deepEqual(weekOf("2026-12-13").focus, ["name", "find", "mat"]);
  assert.deepEqual(weekOf("2026-12-16").focus, ["target", "uturn", "123"]);
  assert.equal(weekOf("2026-12-23").focus.length, 6);
  assert.equal(weekOf("2027-01-20").focus.length, 6, "still Phase 1 after three weeks: keep polishing");
  assert.deepEqual(weekOf("2026-12-30", { phase: 2 }).focus, ["openbar", "engage", "uturn"]);
  assert.equal(weekOf("2026-12-14", { start: "2026-12-14" }).n, 1);
});

test("slot plans name the week's games", () => {
  assert.match(slotPlan("evening", weekOf("2026-12-08")), /Name game, Find it, Mat/);
  assert.match(slotPlan("breakfast", weekOf("2026-12-15")), /Hand target and U-turn/);
  assert.match(slotPlan("walk", weekOf("2026-12-30", { phase: 2 })), /40-minute/);
});

test("ticks are read per day and summed per week", () => {
  const rows = { "ticks/2026-12-07/breakfast": { by: "James" }, "ticks/2026-12-07/evening": { by: "Maggie" }, "ticks/2026-12-09/walk": { by: "James" }, "ticks/2026-12-14/walk": { by: "James" } };
  assert.deepEqual(Object.keys(ticksFor(rows, "2026-12-07")), ["breakfast", "evening"]);
  assert.deepEqual(Object.keys(ticksFor((k) => rows[k], "2026-12-09")), ["walk"]);
  assert.deepEqual(weekTicks(rows, "2026-12-13"), { days: 2, slots: 3 });
  assert.deepEqual(weekTicks(rows, "2026-12-08"), { days: 1, slots: 2 });
});

test("readiness wants two strong sets in a row", () => {
  const T = true, F = false;
  const set = (at, results, where = "home") => ({ at, day: at.slice(0, 10), results, where });
  assert.deepEqual(rate([T, F, T, "x"]), { hits: 2, tries: 3 });
  assert.equal(readiness([]), null);
  const a = set("2026-12-08T19:00", [T, T, T, T, T, T, T, T, T, F]);
  const b = set("2026-12-09T19:00", [T, T, T, T, T, T, T, T, T, T]);
  const c = set("2026-12-10T19:00", [T, T, T, F, F, T, T, T, T, T]);
  assert.equal(readiness([a]).ready, false);
  assert.equal(readiness([b, a]).ready, true);
  assert.equal(readiness([a, b, c]).ready, false);
  assert.equal(readiness([a, b, c]).pct, 80);
  assert.equal(readiness([a, b, set("2026-12-11T12:00", [F, F], "garden")], "home").ready, true);
  assert.equal(readiness([set("2026-12-08T19:00", [T, T, T]), set("2026-12-09T19:00", [T, T, T])]).ready, false, "too few tries");
});

test("the post's window needs three arrivals", () => {
  assert.equal(postWindow([{ time: "11:20" }, { time: "12:05" }]), null);
  assert.deepEqual(postWindow([{ time: "11:20" }, { time: "12:05" }, { time: "11:45" }, { time: "3:00" }]), { n: 3, earliest: "11:20", typical: "11:45", setUp: "11:10" });
});

test("who ticked it", () => {
  assert.equal(whoFrom({ userId: "a", ownerId: "a" }), "James");
  assert.equal(whoFrom({ userId: "b", ownerId: "a" }), "Maggie");
  assert.equal(whoFrom({ userId: "b", ownerId: "a", saved: "Nick" }), "Nick");
  assert.equal(whoFrom({}), null);
});

test("a shared room's back link goes to the right Study", async () => {
  const { homeFor, HOUSEHOLD, room } = await import("../js/registry.js");
  assert.equal(homeFor(null, "a"), null);
  assert.equal(homeFor("a", "a").href, "./");
  assert.equal(homeFor("b", "a").href, "maggie.html");
  for (const id of HOUSEHOLD) assert.ok(room(id), id);
});
