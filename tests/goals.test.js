// Training goals (js/goals-core.js) and their bonus in the Ledger (js/money.js). Made-up figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/goals-core.js";
import { scoreWeek, settingsOf } from "../js/money.js";

const s = (kind, minutes, distanceM) => ({ kind, minutes, ...(distanceM ? { distanceM } : {}) });

test("a month's period runs first to last day; a year's, January to December", () => {
  assert.deepEqual(G.periodOf({ period: "month", start: "2026-02-01" }), { first: "2026-02-01", last: "2026-02-28" });
  assert.deepEqual(G.periodOf({ period: "month", start: "2026-12-01" }), { first: "2026-12-01", last: "2026-12-31" });
  assert.deepEqual(G.periodOf({ period: "year", start: "2027-01-01" }), { first: "2027-01-01", last: "2027-12-31" });
});

test("only full sessions count towards a session goal; minutes count everything of the kind", () => {
  const sess = { measure: "sessions", kind: "strength", minMinutes: 20 };
  assert.equal(G.counts(sess, s("strength", 30)), 1);
  assert.equal(G.counts(sess, s("strength", 10)), 0);
  assert.equal(G.counts(sess, s("cardio", 45)), 0);
  assert.equal(G.counts({ measure: "minutes" }, s("walk", 10)), 10);
  assert.equal(G.counts({ measure: "distance", kind: "walk" }, s("walk", 40, 3200)), 3200);
});

test("a class at least the full length counts once half done; a short warm-up never does", () => {
  const sess = { measure: "sessions", kind: "strength", minMinutes: 20 };
  const cls = (minutes, classMinutes) => ({ kind: "strength", minutes, classMinutes });
  assert.equal(G.counts(sess, cls(18, 20)), 1); // a 20-minute class on an 18-minute clock
  assert.equal(G.counts(sess, cls(19, 30)), 1); // a 30-minute class finished early
  assert.equal(G.counts(sess, cls(12, 30)), 0); // under half
  assert.equal(G.counts(sess, cls(5, 5)), 0);   // a warm-up
  assert.equal(G.counts(sess, s("strength", 18)), 0); // not a class: the minutes decide
  const goal = { period: "month", start: "2026-03-01", measure: "sessions", target: 5, minMinutes: 20 };
  const byDay = { "2026-03-02": [cls(26, 30)], "2026-03-05": [cls(22, 30)], "2026-03-06": [cls(30, 30)], "2026-03-09": [cls(18, 20)], "2026-03-11": [cls(19, 30)] };
  assert.equal(G.progressOf({ goal, byDay, today: "2026-03-12" }).value, 5);
});

test("progress: reached on the day it tips over; pace is calm", () => {
  const goal = { period: "month", start: "2026-03-01", measure: "sessions", target: 4, minMinutes: 20 };
  const byDay = { "2026-03-02": [s("strength", 30)], "2026-03-04": [s("yoga", 25)], "2026-03-09": [s("cardio", 45), s("walk", 15)], "2026-03-12": [s("strength", 30)] };
  const p = G.progressOf({ goal, byDay, today: "2026-03-20" });
  assert.equal(p.value, 4);
  assert.equal(p.reachedDay, "2026-03-12");
  assert.equal(p.pace, "reached");
  const early = G.progressOf({ goal: { ...goal, target: 10 }, byDay, today: "2026-03-10" });
  assert.equal(early.pace, "on");
  const behind = G.progressOf({ goal: { ...goal, target: 20 }, byDay, today: "2026-03-20" });
  assert.equal(behind.pace, "behind");
  assert.match(G.paceLine(goal, behind), /a little behind, plenty of month left/);
});

test("a goal not reached closes quietly: no red, no loss", () => {
  const goal = { period: "month", start: "2026-03-01", measure: "sessions", target: 12 };
  const byDay = Object.fromEntries([...Array(9)].map((_, i) => [`2026-03-${String(i * 3 + 1).padStart(2, "0")}`, [s("strength", 30)]]));
  const p = G.progressOf({ goal, byDay, today: "2026-04-02" });
  assert.equal(p.pace, "closed");
  assert.equal(G.paceLine(goal, p), "9 of 12. Noted.");
});

test("a light week trims the month's target by its share, and says so", () => {
  const goal = { period: "month", start: "2026-03-01", measure: "sessions", target: 12 };
  const { target, trimmed } = G.trimmedTarget(goal, new Set(["2026-03-09"])); // 7 light days of 31
  assert.equal(target, 11); // 12 × (1 − 7/31 × 0.4) = 10.9, rounded up
  assert.equal(trimmed, 1);
  assert.deepEqual(G.trimmedTarget(goal, new Set()), { target: 12, trimmed: 0 });
});

test("the goal bonus lands in the week it was reached, inside the weekly cap", () => {
  const goals = [
    { name: "March strength", reward: { points: 25 }, reached: { day: "2026-03-12", value: 12, target: 12 }, measure: "sessions" },
    { name: "Unrewarded", reached: { day: "2026-03-12", value: 4, target: 4 } },
    { name: "Not yet", reward: { points: 100 } },
  ];
  const by = G.goalBonuses(goals);
  assert.deepEqual(Object.keys(by), ["2026-03-09"]);
  assert.deepEqual(by["2026-03-09"][0], { habit: "March strength", amount: 25, why: "12 of 12" });
  const cfg = settingsOf({});
  const habits = [{ id: "h", name: "Piano", points: 60 }];
  const days = Object.fromEntries(["09", 10, 11, 12, 13, 14, 15].map((d) => [`2026-03-${d}`, { done: { h: true } }]));
  const w = scoreWeek({ habits, days, wk: "2026-03-09", cfg, extra: by["2026-03-09"] });
  assert.equal(w.points, 420 + 25);
  assert.equal(w.counted, cfg.cap, "points don't create money: the cap still holds");
  assert.ok(w.bonuses.some((b) => b.habit === "March strength"));
});

test("a prize is locked only while its goal is open; a goal that closes short lets go", () => {
  const open = [{ id: "g1", reward: { storeId: "boots" }, active: true }];
  assert.ok(G.lockingGoal(open, "boots"));
  assert.equal(G.lockingGoal(open, "other"), null);
  assert.equal(G.lockingGoal([{ ...open[0], closed: true }], "boots"), null);
  const won = [{ ...open[0], reached: { day: "2026-03-12" } }];
  assert.equal(G.lockingGoal(won, "boots"), null);
  assert.equal(G.prizeReached(won, "boots"), true);
  assert.equal(G.prizeReached([{ ...open[0], closed: true }], "boots"), false, "a missed goal's prize waits the usual 48 hours");
});

test("names: a plain name when James gives none", () => {
  assert.equal(G.autoName({ period: "month", start: "2026-12-01", measure: "sessions", kind: "strength" }), "December strength");
  assert.equal(G.autoName({ period: "year", start: "2027-01-01", measure: "distance", kind: "walk" }), "2027 walk distance");
});
