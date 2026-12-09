// sameData (js/ui.js): rows read back from the database have their keys re-sorted (jsonb sorts keys by length,
// then alphabetically). A page that compares with JSON.stringify sees a change that isn't there and saves again,
// which syncs, which redraws, which saves again. Made-up rows only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sameData } from "../js/ui.js";

/** What jsonb does to key order. */
const jsonb = (v) => Array.isArray(v) ? v.map(jsonb)
  : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, jsonb(v[k])]))
  : v;

test("a row read back from the database is the same row", () => {
  const row = { load: 120, fitness: 40.2, fatigue: 55.1, form: -14.9, state: "rest", sessions: [{ id: "a1", load: 120, soft: true }], week: { load: 300, low: 200, high: 400, place: "within" } };
  const back = jsonb(row);
  assert.notEqual(JSON.stringify(back), JSON.stringify(row), "the old comparison called it changed");
  assert.ok(sameData(back, row));
});

test("a real change is still a change", () => {
  assert.ok(!sameData({ a: 1, b: [1, 2] }, { a: 1, b: [2, 1] }), "array order matters");
  assert.ok(!sameData({ a: 1 }, { a: 1, b: 2 }));
  assert.ok(!sameData({ a: { x: 1 } }, { a: { x: "1" } }));
  assert.ok(!sameData({ a: [] }, { a: {} }));
  assert.ok(!sameData(null, {}));
  assert.ok(sameData({ a: 1, gone: undefined }, { a: 1 }), "an undefined key isn't saved, so it doesn't count");
});
