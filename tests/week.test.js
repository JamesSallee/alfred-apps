import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";

const { weekFigures } = await import("../js/study.js");

// Thursday 12 November 2026: the week runs Monday 9th to today.
const now = new Date("2026-11-12T15:00:00");
const at = (s) => new Date(s).getTime();

test("the Study's week counts workout days, pieces read and writing minutes from Monday to today", () => {
  const ledger = fakeStore({
    "days/2026-11-08": { done: { walk: true } }, // last Sunday: not this week
    "days/2026-11-09": { done: { walk: true, workout: "strength" } },
    "days/2026-11-11": { done: { walk: true } },
    "days/2026-11-12": { done: { workout: true } }, // a hand tick, no class: still a workout day
  });
  const focus = fakeStore({
    [`log/${at("2026-11-08T09:00:00")}`]: { k: "focus", label: "Writing", t: at("2026-11-08T09:00:00"), m: 60 },
    [`log/${at("2026-11-10T09:00:00")}`]: { k: "focus", label: "Writing", t: at("2026-11-10T09:00:00"), m: 45 },
    [`log/${at("2026-11-11T09:00:00")}`]: { k: "focus", label: "Admin", t: at("2026-11-11T09:00:00"), m: 25 },
    [`log/${at("2026-11-11T20:00:00")}`]: { k: "breathe", label: "Writing", t: at("2026-11-11T20:00:00"), m: 10 },
  });
  const training = fakeStore({
    "workouts/a": { id: "a", discipline: "strength", start: "2026-11-09T07:00:00" },
    "workouts/b": { id: "b", discipline: "yoga", start: "2026-11-09T19:00:00" }, // same day: one workout day
    "workouts/c": { id: "c", discipline: "cycling", class_id: "x", start: "2026-11-11T07:00:00" },
    "workouts/d": { id: "d", discipline: "outdoor", start: "2026-11-10T07:00:00" }, // not a counted class
    "workouts/e": { id: "e", discipline: "strength", start: "2026-11-06T07:00:00" }, // last week
  });
  const reading = fakeStore({
    "items/1": { kind: "read", title: "One", readAt: "2026-11-10T12:00:00.000Z" },
    "items/2": { kind: "read", title: "Two", readAt: "2026-11-04T12:00:00.000Z" },
    "items/3": { kind: "read", title: "Three" },
  });
  const W = weekFigures({ ledger, focus, training, reading }, now);
  assert.equal(W.days, 4);
  assert.equal(W.ticks, 4);
  assert.deepEqual(W.per, { walk: 2, workout: 2 });
  assert.equal(W.workouts, 3); // Monday (class and tick, once), Wednesday (class), Thursday (tick)
  assert.equal(W.read, 1);
  assert.equal(W.focus, 70);
  assert.equal(W.writing, 45);
});

test("an empty week is all noughts", () => {
  const W = weekFigures({ ledger: fakeStore(), focus: fakeStore(), training: fakeStore(), reading: fakeStore() }, now);
  assert.deepEqual({ ...W, per: undefined }, { days: 4, ticks: 0, per: undefined, workouts: 0, read: 0, focus: 0, writing: 0, food: null, sleep: null, fresh: null });
});

test("the week adds food near target (of days logged) and average sleep, leaving blanks out", async () => {
  const { weekFigures } = await import("../js/study.js");
  const rows = {
    "settings": { food: { targets: [{ since: "2026-01-01", kcal: 2000, protein: 150, carbs: 200, fat: 60 }] } },
    "food/2026-03-02": { entries: [{ kcal: 1950 }] },
    "food/2026-03-03": { entries: [{ kcal: 2600 }] },
    "body/2026-03-02": { sleep: { asleepMin: 400 } },
    "body/2026-03-04": { sleep: { asleepMin: 440 } },
  };
  const training = { get: (k) => rows[k], list: () => [] };
  const W = weekFigures({ training }, new Date(2026, 2, 4, 12));
  assert.deepEqual(W.food, { near: 1, logged: 2 });
  assert.equal(W.sleep, 420);
  const none = weekFigures({ training: { get: () => undefined, list: () => [] } }, new Date(2026, 2, 4, 12));
  assert.equal(none.food, null);
  assert.equal(none.sleep, null);
});

test("the week shows the Training Room's word and effort, but not while it is still learning", () => {
  const training = fakeStore({ "fitness/2026-11-12": { state: "rest", week: { place: "above" } } });
  const W = weekFigures({ ledger: fakeStore(), focus: fakeStore(), training, reading: fakeStore() }, now);
  assert.deepEqual(W.fresh, { word: "Rest earned", effort: "a big week" });
  const learning = fakeStore({ "fitness/2026-11-12": { state: "fresh", learning: true } });
  assert.equal(weekFigures({ ledger: fakeStore(), focus: fakeStore(), training: learning, reading: fakeStore() }, now).fresh, null);
});
