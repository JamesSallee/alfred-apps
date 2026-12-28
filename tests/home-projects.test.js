// Home Projects -> Errand Book: what "Find a time" may write, read back and close. Made-up tasks only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTask, keyFor, ours, isOpen, readBack, closeRow, cleanList, cleanProject, SOURCE } from "../supabase/functions/home-projects/shape.js";

const now = new Date("2026-12-28T16:00:00Z");

test("a task becomes one Home errand with a fixed id, waiting for a slot", () => {
  const t = cleanTask({ id: "hp-42", title: "  Clear the  gutters ", size: 90, link: "https://example.com/t/42", notes: "Ladder in the garage" }, now);
  assert.equal(t.key, "tasks/home-hp-42");
  assert.equal(keyFor("hp-42"), t.key);
  assert.deepEqual(t.value, {
    id: "home-hp-42", title: "Clear the gutters", area: "Home", priority: "Normal", status: "todo", size: 90,
    notes: "Ladder in the garage — https://example.com/t/42", wantsSlot: true, source: SOURCE, homeTask: "hp-42",
    created: "2026-12-28T16:00:00.000Z",
  });
});

test("no size means triage; only a real deadline or plan is kept", () => {
  const v = cleanTask({ id: "a", title: "Bleed radiators", size: "lots", due: "2027-02-30", planFor: "2027-01-05" }, now).value;
  assert.equal(v.triage, true);
  assert.equal("size" in v, false);
  assert.equal("due" in v, false, "not a real date");
  assert.equal("planFor" in v, false, "not a Monday");
  const w = cleanTask({ id: "b", title: "Boiler service", size: 60, due: "2027-03-01", planFor: "2027-01-04", priority: "High" }, now).value;
  assert.equal(w.due, "2027-03-01");
  assert.equal(w.planFor, "2027-01-04");
  assert.equal(w.priority, "High");
  assert.equal(cleanTask({ id: "c", title: "x", planFor: "2027-03" }, now).value.planFor, "2027-03");
  assert.equal("planFor" in cleanTask({ id: "c", title: "x", planFor: "2027-13" }, now).value, false);
});

test("it can never write the calendar, repeats, chores or chore-board fields", () => {
  const v = cleanTask({ id: "d", title: "Sweep chimney", area: "Chores", booked: { start: "x" }, calEvent: "e1", repeats: { n: 1, unit: "year" },
    assignee: "maggie", assignedFor: "home-d", status: "done", wantsSlot: false, link: "javascript:alert(1)" }, now).value;
  assert.equal(v.area, "Home");
  assert.equal(v.status, "todo");
  assert.equal(v.wantsSlot, true);
  for (const k of ["booked", "calEvent", "repeats", "assignee", "assignedFor", "assignedBy", "assignedAt", "doneBy", "nextKey", "notes"])
    assert.equal(k in v, false, k);
});

test("bad ids, missing titles and Maggie's tasks are refused", () => {
  assert.throws(() => cleanTask({ id: "../x", title: "y" }), /isn't a Home Projects id/);
  assert.throws(() => cleanTask({ id: "e", title: "  " }), /needs a title/);
  assert.throws(() => cleanTask({ id: "f", title: "Paint", for: "maggie" }), /only for James/);
  assert.equal(cleanTask({ id: "g", title: "Paint", for: "james" }).value.title, "Paint");
});

test("only rows Home Projects wrote for that task are its own", () => {
  assert.equal(ours({ source: SOURCE, homeTask: "a" }, "a"), true);
  assert.equal(ours({ source: SOURCE, homeTask: "b" }, "a"), false);
  assert.equal(ours({ source: "watch", homeTask: "a" }, "a"), false);
  assert.equal(ours(null, "a"), false);
});

test("reading back says waiting, booked, done or removed, and nothing more", () => {
  const base = { source: SOURCE, homeTask: "a", title: "Gutters", notes: "private", status: "todo" };
  assert.deepEqual(readBack(null), { state: "missing" });
  assert.deepEqual(readBack({ value: base, deleted: false }), { state: "waiting", status: "todo", booked: null, doneAt: null });
  const booked = { ...base, booked: { start: "2027-01-09T10:00", end: "2027-01-09T11:30" }, calEvent: "secret" };
  assert.deepEqual(readBack({ value: booked, deleted: false }),
    { state: "booked", status: "todo", booked: { start: "2027-01-09T10:00", end: "2027-01-09T11:30" }, doneAt: null });
  assert.equal(readBack({ value: { ...base, booked: true }, deleted: false }).state, "waiting", "old-style booked: true has no time");
  assert.equal(readBack({ value: { ...base, status: "done", doneAt: "2027-01-09T12:00:00Z" }, deleted: false }).state, "done");
  assert.equal(readBack({ value: base, deleted: true }).state, "removed");
});

test("an open task stays as James has it; a done or removed one can be asked for again", () => {
  assert.equal(isOpen({ value: { status: "doing" }, deleted: false }), true);
  assert.equal(isOpen({ value: { status: "done" }, deleted: false }), false);
  assert.equal(isOpen({ value: { status: "todo" }, deleted: true }), false);
  assert.equal(isOpen(null), false);
});

test("closing ticks or removes, keeps the booking, and leaves repeats and finished rows alone", () => {
  const row = { value: { id: "home-a", status: "todo", wantsSlot: true, booked: { start: "s", end: "e" }, calEvent: "c1" }, deleted: false };
  const done = closeRow(row, "done", now);
  assert.deepEqual(done.value, { id: "home-a", status: "done", doneAt: "2026-12-28T16:00:00.000Z", wantsSlot: false, booked: { start: "s", end: "e" }, calEvent: "c1" });
  assert.equal(done.deleted, false);
  assert.deepEqual(closeRow(row, "remove", now), { value: row.value, deleted: true });
  assert.ok(closeRow({ value: { status: "done" }, deleted: false }, "done").skip);
  assert.ok(closeRow({ value: { status: "todo", repeats: { n: 1, unit: "year" } }, deleted: false }, "done").skip);
  assert.throws(() => closeRow(row, "delete"), /done" or "remove/);
});

test("the house list keeps only the short copy: no notes, costs or contractors", () => {
  const { value, skipped } = cleanList([
    { id: "p1", title: "Gutters", status: "Planned", target: "2027-04", safety: true, for: "James", every: { n: 6, unit: "month" },
      notes: "private", cost: 400, contractor: "A Firm" },
    { id: "p2", title: "Repaint hall", due: "2027-02-31", for: "the cat", every: { n: 0, unit: "decade" } },
    { id: "p1", title: "Again" },
    { id: "bad id", title: "x" },
  ], now);
  assert.deepEqual(value, {
    projects: [
      { id: "p1", title: "Gutters", status: "Planned", due: null, target: "2027-04", safety: true, for: "james", every: { n: 6, unit: "month" } },
      { id: "p2", title: "Repaint hall", status: "", due: null, target: null, safety: false, for: null, every: null },
    ],
    at: "2026-12-28T16:00:00.000Z", by: SOURCE,
  });
  assert.deepEqual(skipped.map((s) => s.id), ["p1", "bad id"]);
  assert.throws(() => cleanProject({ id: "p3" }), /needs a title/);
});
