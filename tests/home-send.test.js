// "Move to Home Projects": the page's marks and the function's hand-over and answers. Made-up errands only.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeSendOn, canSend, projectChoices, upkeepTo, markSend, unmark, sendState, newlyMoved } from "../js/home-send.js";
import { cleanTo, outgoing, collected, cleanReceived, applyReceived } from "../supabase/functions/home-projects/shape.js";

const now = new Date("2026-12-28T22:00:00Z");

test("the button stays hidden until switched on or opened with #home-test", () => {
  assert.equal(homeSendOn({}, ""), false);
  assert.equal(homeSendOn(null, "#home-test"), true);
  assert.equal(homeSendOn({ homeSend: true }, ""), true);
});

test("only James's open errands can go, never Maggie's chores, Find a time ones or ones already sent", () => {
  assert.equal(canSend({ title: "Fix the fence", status: "todo" }), true);
  assert.equal(canSend({ title: "x", status: "done" }), false);
  assert.equal(canSend({ title: "x", status: "todo" }, "maggie"), false);
  assert.equal(canSend({ title: "x", status: "todo" }, "james"), true);
  assert.equal(canSend({ title: "x", source: "home-projects" }), false);
  assert.equal(canSend({ title: "x", sendHome: { to: { newProject: true } } }), false);
});

test("the picker lists unfinished projects by title, never upkeep", () => {
  const house = { projects: [
    { id: "project-2", title: "Paint the hall", status: "Planned" },
    { id: "project-1", title: "Attic insulation", status: "In progress" },
    { id: "project-3", title: "Label breakers", status: "Done" },
    { id: "upkeep-1", title: "Gutters", status: "Upkeep" },
  ] };
  assert.deepEqual(projectChoices(house).map((p) => p.id), ["project-1", "project-2"]);
  assert.deepEqual(projectChoices(null), []);
});

test("a repeating errand goes to upkeep with its repeat and next date", () => {
  assert.deepEqual(upkeepTo({ repeats: { n: 6, unit: "month" }, due: "2027-04-01" }), { upkeep: { n: 6, unit: "month", next: "2027-04-01" } });
  assert.deepEqual(upkeepTo({ repeats: { n: 1, unit: "year" }, planFor: "2027-09" }), { upkeep: { n: 1, unit: "year", next: "2027-09-01" } });
  assert.equal(upkeepTo({ title: "once" }), null);
});

test("marking, undoing and the states the row shows", () => {
  const x = { id: "a1", title: "Fence", status: "todo" };
  const m = markSend(x, { project: "project-1" }, "2026-12-28T21:00:00.000Z");
  assert.equal(sendState(m), "sending");
  assert.equal(sendState(collected(m, now)), "collected");
  assert.equal(sendState({ ...m, sendHome: { ...m.sendHome, refused: "No such project" } }), "refused");
  assert.deepEqual(unmark(m), x);
  assert.equal(sendState(x), null);
});

test("the function hands over marked, open, unrefused errands, oldest first, with only what Home Projects needs", () => {
  const rows = [
    { key: "tasks/b", deleted: false, value: { title: "Rain sensor", status: "todo", priority: "High", due: "2027-03-01", notes: "Zone 3", assignee: "x",
      sendHome: { to: { newProject: true }, at: "2026-12-28T21:05:00Z" } } },
    { key: "tasks/a", deleted: false, value: { title: "Gutters", status: "todo", repeats: { n: 6, unit: "month" },
      sendHome: { to: { upkeep: { n: 6, unit: "month", next: "2027-04-01" } }, at: "2026-12-28T21:00:00Z" } } },
    { key: "tasks/c", deleted: false, value: { title: "Refused", status: "todo", sendHome: { to: { newProject: true }, at: "x", refused: "no" } } },
    { key: "tasks/d", deleted: true, value: { title: "Gone", sendHome: { to: { newProject: true }, at: "x" } } },
    { key: "tasks/e", deleted: false, value: { title: "Bad target", sendHome: { to: { anything: 1 }, at: "x" } } },
    { key: "tasks/f", deleted: false, value: { title: "Done", status: "done", sendHome: { to: { newProject: true }, at: "x" } } },
  ];
  assert.deepEqual(outgoing(rows), [
    { id: "a", title: "Gutters", to: { upkeep: { n: 6, unit: "month", next: "2027-04-01" } }, due: null, priority: "Normal", for: "james", notes: "" },
    { id: "b", title: "Rain sensor", to: { newProject: true }, due: "2027-03-01", priority: "High", for: "james", notes: "Zone 3" },
  ]);
  assert.deepEqual(cleanTo({ project: "project-9", extra: 1 }), { project: "project-9" });
  assert.equal(cleanTo({ project: "upkeep-9" }), null);
});

test("answers are checked", () => {
  assert.deepEqual(cleanReceived({ id: "a", item: "upkeep-7", link: "https://example.com/u/7" }), { id: "a", item: "upkeep-7", link: "https://example.com/u/7" });
  assert.deepEqual(cleanReceived({ id: "a", item: "task-7", link: "javascript:x" }), { id: "a", item: "task-7", link: null });
  assert.deepEqual(cleanReceived({ id: "a", refused: "  No such project " }), { id: "a", refused: "No such project" });
  assert.throws(() => cleanReceived({ id: "../a", item: "task-1" }), /errand id/);
  assert.throws(() => cleanReceived({ id: "a", item: "chore-1" }), /item must be/);
});

test("a made item moves the errand out, even after a late Undo; a refusal keeps it with the reason", () => {
  const sent = { key: "tasks/a", deleted: false, value: { title: "Fence", sendHome: { to: { newProject: true }, at: "t", collected: "t" } } };
  const made = applyReceived(sent, { id: "a", item: "project-9", link: "https://example.com/p/9" }, now);
  assert.equal(made.deleted, true);
  assert.deepEqual(made.value.movedTo, { item: "project-9", link: "https://example.com/p/9", at: "2026-12-28T22:00:00.000Z" });
  const undone = { ...sent, value: { title: "Fence" } };
  assert.equal(applyReceived(undone, { id: "a", item: "project-9" }, now).value.movedTo.late, true, "collection wins");
  assert.ok(applyReceived({ ...sent, deleted: true, value: made.value }, { id: "a", item: "project-9" }).skip, "answered twice");
  assert.ok(applyReceived({ ...sent, deleted: true }, { id: "a", item: "project-9" }).skip, "removed here meanwhile");
  assert.ok(applyReceived(null, { id: "a", item: "project-9" }).skip);
  const no = applyReceived(sent, { id: "a", refused: "No such project" }, now);
  assert.equal(no.deleted, false);
  assert.equal(no.value.sendHome.refused, "No such project");
  assert.ok(applyReceived(undone, { id: "a", refused: "x" }).skip, "nothing waiting");
});

test("the page announces each moved errand once, recent ones only", () => {
  const rows = {
    "tasks/a": { deleted: true, value: { title: "Fence", movedTo: { item: "project-1", link: "https://example.com", at: "2026-12-28T21:00:00Z" } } },
    "tasks/b": { deleted: true, value: { title: "Old", movedTo: { item: "task-1", at: "2026-11-01T00:00:00Z" } } },
    "tasks/c": { deleted: true, value: { title: "Just deleted" } },
    "tasks/d": { deleted: false, value: { title: "Open" } },
  };
  const seen = new Set();
  assert.deepEqual(newlyMoved(rows, seen, "2026-12-26").map((m) => m.key), ["tasks/a"]);
  seen.add("tasks/a");
  assert.deepEqual(newlyMoved(rows, seen, "2026-12-26"), []);
});
