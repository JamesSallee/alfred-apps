// "Your year in training" (js/year-core.js). Made-up figures only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { yearSummary, yearToShow } from "../js/year-core.js";

test("the card shows in December, and lingers for the first half of January", () => {
  assert.equal(yearToShow("2026-12-01"), 2026);
  assert.equal(yearToShow("2027-01-10"), 2026);
  assert.equal(yearToShow("2027-01-20"), null);
  assert.equal(yearToShow("2026-07-04"), null);
});

test("a year adds up sessions, minutes, kinds, distance, repeats and goals, and leaves other years out", () => {
  const byDay = {
    "2025-12-31": [{ kind: "strength", minutes: 30 }],
    "2026-01-05": [{ kind: "strength", minutes: 30 }, { kind: "walk", minutes: 40, distanceM: 3200 }],
    "2026-06-10": [{ kind: "cardio", minutes: 45, distanceM: 20000 }],
    "2026-06-11": [],
  };
  const classes = [{ class_id: "c1", start: "2026-02-01" }, { class_id: "c1", start: "2026-05-01" }, { class_id: "c2", start: "2026-05-02" }, { class_id: "c3", start: "2025-05-02" }, { class_id: "c3", start: "2026-05-03" }];
  const goals = [{ name: "March strength", reached: { day: "2026-03-28" } }, { name: "Last year", reached: { day: "2025-12-20" } }, { name: "Open" }];
  const s = yearSummary({ year: 2026, byDay, classes, goals });
  assert.equal(s.sessions, 3);
  assert.equal(s.days, 2);
  assert.equal(s.minutes, 115);
  assert.deepEqual(s.kinds, { strength: 1, cardio: 1, yoga: 0, walk: 1, other: 0 });
  assert.equal(s.walkM, 3200);
  assert.equal(s.distanceM, 23200);
  assert.equal(s.months[0], 70);
  assert.equal(s.months[5], 45);
  assert.equal(s.repeats, 1);
  assert.deepEqual(s.goals, ["March strength"]);
});
