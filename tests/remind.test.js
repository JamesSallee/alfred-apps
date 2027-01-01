// Daily reminders (supabase/functions/alfred-remind/remind.js): meditate and journal, one tap each, never twice.
import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { REMINDERS, dueReminders, withSettings, reminderTap } from "../supabase/functions/alfred-remind/remind.js";
import { payloadToNotice } from "../supabase/functions/breather/notice.js";

const ids = (list) => list.map((r) => r.id);
const at = (h, m = 0) => h * 60 + m;

test("writing taps at 8 (opening Start), none once Write is ticked", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(8, 0) })), ["write"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(8, 5), done: { write: true } })), []);
  assert.deepEqual(ids(dueReminders({ nowMin: at(8, 0), settings: { write: { off: true } } })), []);
});

test("meditate taps at 6:30 and journal at 10 pm, by default", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 30) })), ["meditate"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(22, 0) })), ["journal"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 25) })), []);
  assert.deepEqual(ids(dueReminders({ nowMin: at(12, 0) })), []);
});

test("a second sitting taps at 5:30 pm, even when the morning one is ticked", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(17, 30), done: { meditate: 20 } })), ["meditate-pm"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(17, 35), taps: [{ id: "meditate-pm", at: "x" }] })), []);
});

test("a late run still taps, but not long after", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 45) })), ["meditate"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 50) })), []);
});

test("never twice in a day", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 35), taps: [{ id: "meditate", at: "x" }] })), []);
});

test("no tap once the Ledger shows it done", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(22, 0), done: { journal: true } })), []);
  assert.deepEqual(ids(dueReminders({ nowMin: at(6, 30), done: { meditate: 10 } })), []);
});

test("settings move a time or switch one off; nonsense falls back to the default", () => {
  assert.deepEqual(ids(dueReminders({ nowMin: at(7, 0), settings: { meditate: { at: "07:00" } } })), ["meditate"]);
  assert.deepEqual(ids(dueReminders({ nowMin: at(22, 0), settings: { journal: { off: true } } })), []);
  assert.equal(withSettings({ meditate: { at: "soon" } })[0].at, "06:30");
});

test("the taps open the right rooms, quietly, and never mention a miss", () => {
  const tap = (id) => reminderTap(REMINDERS.find((r) => r.id === id));
  const m = tap("meditate"), w = tap("write"), j = tap("journal");
  assert.equal(tap("meditate-pm").open, "focus.html");
  assert.equal(m.open, "focus.html");
  assert.equal(w.open, "desk.html"); // the Desk always shows Start
  assert.equal(j.open, "desk.html#journal");
  const n = payloadToNotice({ ...j, kind: "reminders" });
  assert.equal(n.options.tag, "reminders");
  assert.equal(n.options.data.open, "desk.html#journal");
  assert.deepEqual(n.options.actions, []);
  for (const r of REMINDERS) assert.doesNotMatch(r.body, /\b(miss|missed|skip|streak|again|still)\b/i);
});
