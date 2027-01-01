// The duty roster for the Ministry game (supabase/functions/duty-roster/roster.js). Every row here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildRoster, isMaraWalk, kindOf, mondayOf, nyParts, partOfDay, readWorkoutTitle, recordsByDay, weekDates,
} from "../supabase/functions/duty-roster/roster.js";

const MON = "2027-01-04";
const ev = (id, title, start, end) => ({ id, title, start, end, allDay: false, alfred: true });
const base = (over = {}) => ({ today: "2027-01-06", monday: MON, now: "2027-01-06T20:00:00Z", ...over });

test("weeks run Monday to Sunday, New York time", () => {
  assert.equal(mondayOf("2027-01-10"), "2027-01-04"); // a Sunday
  assert.equal(mondayOf("2027-01-04"), "2027-01-04");
  assert.deepEqual(weekDates(MON).slice(-1), ["2027-01-10"]);
  assert.deepEqual(nyParts("2027-01-05T03:30:00.000Z"), { date: "2027-01-04", time: "22:30" });
  assert.equal(partOfDay("08:30"), "morning");
  assert.equal(partOfDay("12:05"), "midday");
  assert.equal(partOfDay("17:15"), "evening");
});

test("Alfred's workout titles: type, area and easy", () => {
  assert.deepEqual(readWorkoutTitle("◆ Workout: strength (legs)"), { types: ["strength"], area: "legs" });
  assert.deepEqual(readWorkoutTitle("◆ Workout: strength (upper)"), { types: ["strength"], area: "upper" });
  assert.deepEqual(readWorkoutTitle("◆ Workout: strength"), { types: ["strength"] });
  assert.deepEqual(readWorkoutTitle("◆ Workout: cardio (easy ride)"), { types: ["cardio"], easy: true });
  assert.deepEqual(readWorkoutTitle("◆ Workout: yoga or an easy ride"), { types: ["cardio", "yoga"], easy: true });
  assert.equal(readWorkoutTitle("◆ Writing: a made-up piece"), null);
  assert.equal(readWorkoutTitle("Workout with a friend"), null);
  assert.ok(isMaraWalk("◆ Walk Mara"));
  assert.equal(kindOf("cycling"), "cardio");
  assert.equal(kindOf("stretching"), "yoga");
  assert.equal(kindOf("walking"), null);
  assert.equal(kindOf("meditation"), null);
});

test("planned, done, partly and unknown; only names of exercises leave", () => {
  const calendar = {
    "2027-01-04": [ev("a1", "◆ Workout: strength (legs)", "2027-01-04T17:15:00-05:00", "2027-01-04T18:00:00-05:00"),
      ev("w1", "◆ Walk Mara", "2027-01-04T12:00:00-05:00", "2027-01-04T12:25:00-05:00"),
      ev("x1", "Dentist", "2027-01-04T09:00:00-05:00", "2027-01-04T10:00:00-05:00")],
    "2027-01-05": [ev("a2", "◆ Workout: cardio", "2027-01-05T12:00:00-05:00", "2027-01-05T12:45:00-05:00")],
    "2027-01-06": [ev("a3", "◆ Workout: strength (upper)", "2027-01-06T17:15:00-05:00", "2027-01-06T18:00:00-05:00")],
    "2027-01-07": [ev("a4", "◆ Workout: yoga", "2027-01-07T17:15:00-05:00", "2027-01-07T18:00:00-05:00")],
  };
  const workouts = [
    { id: "p1", discipline: "strength", start: "2027-01-04T22:20:00.000Z", minutes: 30, class_minutes: 30,
      moves: [{ name: "Goblet Squat", tier: "heavy", seconds: 40 }, { name: "Goblet Squat", tier: "heavy" }, { name: "Lunge", tier: "medium" }],
      hr: { avg: 120 } },
    { id: "p2", discipline: "strength", start: "2027-01-04T22:52:00.000Z", minutes: 5, class_minutes: 5, moves: [{ name: "Plank" }] },
    { id: "p3", discipline: "strength", start: "2027-01-06T22:20:00.000Z", minutes: 18, class_minutes: 30, moves: [{ name: "Curl" }] },
  ];
  const r = buildRoster(base({ calendar, workouts }));
  assert.equal(r.subjectToChange, true);
  assert.equal(r.planned, true);
  const [mon, tue, wed, thu] = r.days;
  assert.equal(mon.sessions.length, 1, "the dentist never appears");
  assert.deepEqual(mon.sessions[0], {
    id: "a1", type: "strength", time: "17:15", part: "evening", minutes: 45, area: "legs", status: "done",
    did: { kind: "strength", minutes: 35, source: "peloton", classMinutes: 30, exercises: ["Goblet Squat", "Lunge", "Plank"] },
  });
  assert.deepEqual(mon.walks, [{ time: "12:00", minutes: 25 }]);
  assert.equal(tue.sessions[0].status, "unknown", "no record is unknown, never skipped");
  assert.equal(wed.sessions[0].status, "partly");
  assert.equal(thu.sessions[0].status, "planned");
  const text = JSON.stringify(r);
  for (const word of ["heavy", "medium", "tier", '"hr"', "Dentist", "seconds"]) assert.ok(!text.includes(word), word);
});

test("a moved block keeps its id; a swap is done, not missed; rest is rest", () => {
  const calendar = {
    "2027-01-05": [ev("a2", "◆ Workout: strength", "2027-01-05T12:00:00-05:00", "2027-01-05T12:45:00-05:00")], // moved here from Monday
    "2027-01-04": [ev("a9", "◆ Workout: strength", "2027-01-04T12:00:00-05:00", "2027-01-04T12:45:00-05:00")],
    "2027-01-03": [],
  };
  const workouts = [{ id: "p9", discipline: "cycling", start: "2027-01-04T17:05:00.000Z", minutes: 30, class_minutes: 30 }];
  const ledger = { "2027-01-05": { rest: true, done: {} } };
  const r = buildRoster(base({ calendar, workouts, ledger }));
  assert.equal(r.days[0].sessions[0].status, "done");
  assert.equal(r.days[0].sessions[0].swapped, true);
  assert.equal(r.days[0].sessions[0].did.kind, "cardio");
  assert.equal(r.days[1].sessions[0].id, "a2");
  assert.equal(r.days[1].sessions[0].status, "rest");
  assert.equal(r.days[1].rest, true);
});

test("the watch counts once, the Ledger tick stands in, and an unplanned session is extra", () => {
  const calendar = {
    "2027-01-04": [ev("a1", "◆ Workout: yoga or an easy ride", "2027-01-04T09:00:00-05:00", "2027-01-04T09:45:00-05:00")],
    "2027-01-05": [ev("a2", "◆ Workout: strength", "2027-01-05T12:00:00-05:00", "2027-01-05T12:45:00-05:00")],
  };
  const workouts = [{ id: "p1", discipline: "yoga", start: "2027-01-04T14:05:00.000Z", minutes: 20, class_minutes: 20 }];
  const body = {
    "2027-01-04": { workouts: [{ id: "g1", kind: "yoga", start: "2027-01-04T14:05:00.000Z", minutes: 20, peloton: "p1", hrAvg: 90 }], sleep: { asleepMin: 400 }, steps: 9000 },
    "2027-01-06": { workouts: [{ id: "g2", kind: "cardio", start: "2027-01-06T23:00:00.000Z", minutes: 25 }, { id: "g3", kind: "walk", start: "2027-01-06T17:00:00.000Z", minutes: 40 }] },
  };
  const ledger = { "2027-01-05": { done: { workout: "strength" } } };
  const r = buildRoster(base({ calendar, workouts, body, ledger }));
  assert.equal(r.days[0].sessions[0].type, "either");
  assert.deepEqual(r.days[0].sessions[0].either, ["cardio", "yoga"]);
  assert.equal(r.days[0].sessions[0].did.source, "peloton");
  assert.equal(r.days[0].extra.length, 0, "the watch's copy of the class isn't counted again");
  assert.deepEqual(r.days[1].sessions[0].did, { kind: "strength", source: "ledger" });
  assert.deepEqual(r.days[2].extra, [{ status: "done", did: { kind: "cardio", minutes: 25, source: "watch" } }]);
  const text = JSON.stringify(r);
  for (const word of ["asleepMin", "steps", "hrAvg", "9000"]) assert.ok(!text.includes(word), word);
});

test("a week the Sunday plan hasn't booked says so", () => {
  const r = buildRoster(base({ calendar: { "2027-01-04": [ev("m", "◆ Walk Mara", "2027-01-04T12:00:00-05:00", "2027-01-04T12:25:00-05:00")] } }));
  assert.equal(r.planned, false);
  assert.equal(r.days.length, 7);
  assert.ok(r.days.every((d) => d.sessions.length === 0 && d.rest === false));
});

test("records land on their New York day", () => {
  const rec = recordsByDay({ workouts: [{ id: "p", discipline: "strength", start: "2027-01-05T03:00:00.000Z", minutes: 30 }] });
  assert.deepEqual(Object.keys(rec), ["2027-01-04"]);
});
